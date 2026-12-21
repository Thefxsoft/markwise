import "server-only";
import { GoogleSpeech } from "./google";
import type { SpeechProvider } from "./types";

let provider: SpeechProvider | null = null;

// The one place that picks the speech provider.
export function getSpeech(): SpeechProvider {
  if (provider) return provider;
  const name = process.env.SPEECH_PROVIDER ?? "google";
  switch (name) {
    case "google":
      provider = new GoogleSpeech();
      return provider;
    default:
      throw new Error(`Unknown SPEECH_PROVIDER: ${name}`);
  }
}
