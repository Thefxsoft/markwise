// Provider-neutral speech interface. Raw audio is only ever held in memory for
// the length of one request: it is transcribed, then dropped. No voice
// identification and no emotion detection.

export const SAMPLE_RATE = 16_000; // browser sends 16 kHz mono 16-bit PCM
export const MAX_RECORDING_SECONDS = 60;

export type Transcript = { text: string; seconds: number };
export type Speech = { audio: Buffer; mimeType: string; seconds: number };

// What the learner's device sends. The website sends raw 16 kHz PCM; the apps
// send what the phone records natively: WAV on iPhone, Opus in WebM or Ogg on
// Android.
export type AudioFormat = "pcm16" | "wav" | "webm_opus" | "ogg_opus";
export type AudioInput = { format: AudioFormat; data: Buffer; sampleRate: number };

export function audioFormatFrom(contentType: string | null): AudioFormat | null {
  const t = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (t === "application/octet-stream" || t === "audio/l16" || t === "audio/pcm") return "pcm16";
  if (t === "audio/wav" || t === "audio/x-wav" || t === "audio/wave") return "wav";
  if (t === "audio/webm") return "webm_opus";
  if (t === "audio/ogg") return "ogg_opus";
  return null;
}

export interface SpeechProvider {
  readonly name: string;
  transcribe(audio: AudioInput): Promise<Transcript>;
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
