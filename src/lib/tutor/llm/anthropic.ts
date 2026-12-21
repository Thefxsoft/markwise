import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ToolCallLog, TurnRequest, TurnResponse, TurnUsage, TutorLLM } from "./types";

type Msg = Anthropic.Beta.BetaMessageParam;
type Effort = "low" | "medium" | "high" | "xhigh" | "max";

const PROVIDER = "anthropic";
// A turn is: reply, or a few tool calls then a reply. Anything longer is a loop.
const MAX_ROUNDS = 8;

export class AnthropicTutor implements TutorLLM {
  readonly provider = PROVIDER;
  readonly model: string;
  private readonly effort: Effort;
  private readonly client: Anthropic;

  constructor(opts: { model?: string; effort?: Effort; client?: Anthropic } = {}) {
    this.model = opts.model ?? "claude-opus-5-5";
    this.effort = opts.effort ?? "low";
    this.client = opts.client ?? new Anthropic(); // reads ANTHROPIC_API_KEY on the server
  }

  async takeTurn(req: TurnRequest): Promise<TurnResponse> {
    const prior = this.priorMessages(req);
    const added: Msg[] = [{ role: "user", content: req.learnerText }];
    if (req.turnNote) added.push({ role: "system", content: req.turnNote } as Msg);

    const tools: Anthropic.Beta.BetaTool[] = req.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Beta.BetaTool.InputSchema,
      strict: true,
    }));

    const usage: TurnUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const toolCalls: ToolCallLog[] = [];
    const texts: string[] = [];
    let refused = false;
    let stoppedBy: TurnResponse["stoppedBy"];
    let servedBy = this.model;

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const response = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 8000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: this.effort },
        cache_control: { type: "ephemeral" },
        system: req.system,
        tools,
        messages: [...prior, ...added],
      });
      servedBy = response.model;
      usage.inputTokens += response.usage.input_tokens;
      usage.outputTokens += response.usage.output_tokens;
      usage.cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;
      usage.cacheWriteTokens += response.usage.cache_creation_input_tokens ?? 0;

      // Keep the whole assistant turn (thinking included) so it replays unchanged.
      added.push({ role: "assistant", content: response.content });
      for (const block of response.content) if (block.type === "text" && block.text.trim()) texts.push(block.text.trim());

      if (response.stop_reason === "refusal") {
        refused = true;
        break;
      }
      if (response.stop_reason !== "tool_use") break;

      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        const outcome = await req.runTool(block.name, block.input).catch((e: Error) => ({
          content: { error: e.message },
          isError: true,
          stop: undefined,
        }));
        toolCalls.push({ name: block.name, input: block.input, isError: Boolean(outcome.isError) });
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(outcome.content),
          is_error: outcome.isError,
        });
        if (outcome.stop) stoppedBy = outcome.stop === "safeguarding" ? "safeguarding" : (stoppedBy ?? outcome.stop);
      }
      added.push({ role: "user", content: results });
      if (stoppedBy) break;
    }

    return {
      text: texts.join("\n\n"),
      toolCalls,
      state: { provider: PROVIDER, data: added },
      usage,
      model: servedBy,
      refused,
      stoppedBy,
    };
  }

  // Replays earlier turns exactly as they were sent and received. If any came
  // from another provider, falls back to the plain transcript.
  private priorMessages(req: TurnRequest): Msg[] {
    if (req.priorState.every((s) => s.provider === PROVIDER)) {
      return req.priorState.flatMap((s) => s.data as Msg[]);
    }
    const msgs: Msg[] = [];
    for (const line of req.transcript) {
      const role = line.speaker === "tutor" ? "assistant" : "user";
      if (!msgs.length && role === "assistant") msgs.push({ role: "user", content: "(Lesson started.)" });
      msgs.push({ role, content: line.text });
    }
    return msgs;
  }
}
