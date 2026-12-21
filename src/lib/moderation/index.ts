import "server-only";
import { AnthropicModerator } from "./anthropic";
import type { Moderator } from "./types";

export * from "./types";

// The one place that picks the moderation provider. MODERATION_MODEL can be
// set to a cheaper model (for example claude-haiku-5-5) once it has been
// tested against the moderation examples.
export function getModerator(): Moderator {
  const provider = process.env.MODERATION_PROVIDER ?? "anthropic";
  switch (provider) {
    case "anthropic":
      return new AnthropicModerator({ model: process.env.MODERATION_MODEL || undefined });
    default:
      throw new Error(`Unknown MODERATION_PROVIDER: ${provider}`);
  }
}
