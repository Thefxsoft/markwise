import "server-only";
import { AnthropicTutor } from "./anthropic";
import type { TutorLLM } from "./types";

// The one place that picks the tutor's model provider.
export function getTutorLLM(): TutorLLM {
  const provider = process.env.TUTOR_PROVIDER ?? "anthropic";
  switch (provider) {
    case "anthropic":
      return new AnthropicTutor({
        model: process.env.TUTOR_MODEL || undefined,
        effort: (process.env.TUTOR_EFFORT as "low" | "medium" | "high" | undefined) || undefined,
      });
    default:
      throw new Error(`Unknown TUTOR_PROVIDER: ${provider}`);
  }
}
