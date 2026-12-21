import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AnthropicTutor } from "../llm/anthropic";
import type { TurnRequest } from "../llm/types";

// A stand-in for the Anthropic client that returns scripted responses and
// records each request.
function fakeClient(responses: object[]) {
  const requests: Record<string, unknown>[] = [];
  const create = vi.fn(async (body: Record<string, unknown>) => {
    requests.push(structuredClone(body));
    const next = responses.shift();
    if (!next) throw new Error("no more scripted responses");
    return { model: "claude-opus-5-5", usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 50, cache_creation_input_tokens: 0 }, ...next };
  });
  return { client: { beta: { messages: { create } } } as never, requests };
}

const text = (t: string) => ({ type: "text", text: t });
const toolUse = (id: string, name: string, input: object) => ({ type: "tool_use", id, name, input });

function request(overrides: Partial<TurnRequest> = {}): TurnRequest {
  return {
    system: "SYSTEM",
    priorState: [],
    transcript: [],
    learnerText: "hi",
    tools: [{ name: "calculate", description: "d", parameters: { type: "object", properties: {}, required: [], additionalProperties: false } }],
    runTool: async () => ({ content: { result: "7" } }),
    ...overrides,
  };
}

describe("AnthropicTutor", () => {
  it("runs tools, then returns the final reply and the turn's messages", async () => {
    const { client, requests } = fakeClient([
      { stop_reason: "tool_use", content: [toolUse("t1", "calculate", { expression: "3+4" })] },
      { stop_reason: "end_turn", content: [text("3 + 4 is 7. What's 7 + 5?")] },
    ]);
    const runTool = vi.fn(async () => ({ content: { result: "7" } }));
    const res = await new AnthropicTutor({ client }).takeTurn(request({ runTool, turnNote: "Lesson clock: 2 of 25 minutes." }));

    expect(runTool).toHaveBeenCalledWith("calculate", { expression: "3+4" });
    expect(res.text).toBe("3 + 4 is 7. What's 7 + 5?");
    expect(res.toolCalls).toEqual([{ name: "calculate", input: { expression: "3+4" }, isError: false }]);
    expect(res.usage).toEqual({ inputTokens: 200, outputTokens: 40, cacheReadTokens: 100, cacheWriteTokens: 0 });

    // Request shape: strict tools, adaptive thinking, fallbacks, cached system prompt.
    const first = requests[0];
    expect(first.model).toBe("claude-opus-5-5");
    expect(first.thinking).toEqual({ type: "adaptive" });
    expect(first.fallbacks).toBe("default");
    expect((first.tools as { strict: boolean }[])[0].strict).toBe(true);
    expect(first.messages).toEqual([
      { role: "user", content: "hi" },
      { role: "system", content: "Lesson clock: 2 of 25 minutes." },
    ]);
    // Second request carries the tool result.
    const second = requests[1].messages as { role: string; content: unknown }[];
    expect(second.at(-1)).toEqual({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: "t1", content: '{"result":"7"}', is_error: undefined }],
    });
  });

  it("replays earlier turns unchanged, so history is append-only", async () => {
    const { client, requests } = fakeClient([{ stop_reason: "end_turn", content: [text("Good.")] }]);
    const earlier = [
      { role: "user", content: "(open)" },
      { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "sig" }, text("Hello!")] },
    ];
    await new AnthropicTutor({ client }).takeTurn(request({ priorState: [{ provider: "anthropic", data: earlier }], learnerText: "4" }));
    expect(requests[0].messages).toEqual([...earlier, { role: "user", content: "4" }]);
  });

  it("stops the turn when a safeguarding flag is raised", async () => {
    const { client, requests } = fakeClient([
      { stop_reason: "tool_use", content: [toolUse("t1", "raise_safeguarding_flag", { reason: "x" })] },
      { stop_reason: "end_turn", content: [text("should not be requested")] },
    ]);
    const res = await new AnthropicTutor({ client }).takeTurn(
      request({ runTool: async () => ({ content: { stopped: true }, stop: "safeguarding" }) }),
    );
    expect(res.stoppedBy).toBe("safeguarding");
    expect(requests).toHaveLength(1);
  });

  it("reports a refusal instead of passing its text on", async () => {
    const { client } = fakeClient([{ stop_reason: "refusal", content: [] }]);
    const res = await new AnthropicTutor({ client }).takeTurn(request());
    expect(res.refused).toBe(true);
    expect(res.text).toBe("");
  });

  it("returns tool errors to the model instead of crashing", async () => {
    const { client, requests } = fakeClient([
      { stop_reason: "tool_use", content: [toolUse("t1", "calculate", { expression: "x" })] },
      { stop_reason: "end_turn", content: [text("Let's try that another way.")] },
    ]);
    const res = await new AnthropicTutor({ client }).takeTurn(
      request({
        runTool: async () => {
          throw new Error("boom");
        },
      }),
    );
    expect(res.toolCalls[0].isError).toBe(true);
    const last = (requests[1].messages as { content: { is_error?: boolean }[] }[]).at(-1)!;
    expect(last.content[0].is_error).toBe(true);
  });
});
