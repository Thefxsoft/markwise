// Provider-neutral interface for the tutor's language model. Each provider
// lives in one file in this folder; switching supplier means writing one new
// adapter and changing TUTOR_PROVIDER.

export type JsonSchema = Record<string, unknown>;

export type ToolSpec = {
  name: string;
  description: string;
  /** JSON Schema for the input object (additionalProperties: false, all fields required). */
  parameters: JsonSchema;
};

export type ToolOutcome = {
  content: unknown;
  isError?: boolean;
  /** Stop the turn after this tool: the lesson ended, or a safeguarding concern was raised. */
  stop?: "end_lesson" | "safeguarding";
};

export type ToolCallLog = { name: string; input: unknown; isError: boolean };

export type TranscriptLine = { speaker: "learner" | "tutor" | "system"; text: string };

export type TurnRequest = {
  /** Stable for the whole lesson, so it can be cached. */
  system: string;
  /** Opaque state saved from earlier turns of this lesson, oldest first. */
  priorState: { provider: string; data: unknown }[];
  /** Plain transcript, used if earlier turns came from a different provider. */
  transcript: TranscriptLine[];
  learnerText: string;
  /** Short operator note for this turn only, e.g. the lesson clock. */
  turnNote?: string;
  tools: ToolSpec[];
  runTool: (name: string, input: unknown) => Promise<ToolOutcome>;
};

export type TurnUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

export type TurnResponse = {
  text: string;
  toolCalls: ToolCallLog[];
  /** Save this and pass it back in priorState next turn. */
  state: { provider: string; data: unknown };
  usage: TurnUsage;
  model: string;
  refused: boolean;
  stoppedBy?: "end_lesson" | "safeguarding";
};

export interface TutorLLM {
  readonly provider: string;
  readonly model: string;
  takeTurn(request: TurnRequest): Promise<TurnResponse>;
}
