// Provider-neutral speech interface. Raw audio is only ever held in memory for
// the length of one request: it is transcribed, then dropped. No voice
// identification and no emotion detection.

export const SAMPLE_RATE = 16_000; // browser sends 16 kHz mono 16-bit PCM
export const MAX_RECORDING_SECONDS = 60;

export type Transcript = { text: string; seconds: number };
export type Speech = { audio: Buffer; mimeType: string; seconds: number };

export interface SpeechProvider {
  readonly name: string;
  transcribe(pcm16: Buffer): Promise<Transcript>;
  speak(text: string, voiceId: string, speakingRate: number): Promise<Speech>;
}

export function pcmSeconds(pcm16: Buffer) {
  return pcm16.length / 2 / SAMPLE_RATE;
}

// Speech takes roughly 2.5 words a second at a calm pace.
export function estimateSpeechSeconds(text: string, rate = 1) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.ceil(words / 2.5 / rate);
}

// Text read aloud: drop characters a voice would stumble on.
export function speakable(text: string) {
  return text
    .replace(/[*_#`>]/g, "")
    .replace(/(\d)\s*\/\s*(\d)/g, "$1 over $2")
    .replace(/\^2\b/g, " squared")
    .replace(/\^3\b/g, " cubed")
    .replace(/\^(\d+)/g, " to the power $1")
    .replace(/(\d)\s*[x×]\s*(\d)/g, "$1 times $2")
    .replace(/(\d)\s*[−-]\s*(\d)/g, "$1 minus $2")
    .replace(/\s+/g, " ")
    .trim();
}
