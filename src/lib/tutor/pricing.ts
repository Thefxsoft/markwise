// US dollars per million tokens, from Anthropic's published prices (Dec 2026).
// Update when prices change. Used only to log the running cost of each lesson.
const USD_PER_MTOK: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

export function costPence(model: string, u: Usage): number {
  const p = USD_PER_MTOK[model];
  if (!p) return 0;
  const usd =
    (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.cacheWrite) /
    1_000_000;
  const gbpPerUsd = Number(process.env.GBP_PER_USD ?? "0.79");
  return Math.round(usd * gbpPerUsd * 100 * 100) / 100; // pence, 2 dp
}
