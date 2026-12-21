"use client";

// Browser audio for voice lessons: records the microphone as 16 kHz mono
// 16-bit PCM (works the same on iPhone, Android and desktop), and plays the
// tutor's MP3 through an analyser so the character can lip-sync.

export const TARGET_RATE = 16_000;
export const MAX_SECONDS = 60;

let shared: AudioContext | null = null;

// Must first be called from a tap, so phones allow sound.
export function audioContext() {
  if (!shared) shared = new AudioContext();
  if (shared.state === "suspended") void shared.resume();
  return shared;
}

function downsample(input: Float32Array, fromRate: number): Int16Array {
  const ratio = fromRate / TARGET_RATE;
  const out = new Int16Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const v = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

export type Recording = { stop: () => Promise<Blob>; cancel: () => void };

export async function startRecording(onAutoStop: () => void): Promise<Recording> {
  const ctx = audioContext();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Int16Array[] = [];
  let samples = 0;
  processor.onaudioprocess = (e) => {
    const chunk = downsample(e.inputBuffer.getChannelData(0), ctx.sampleRate);
    chunks.push(chunk);
    samples += chunk.length;
    if (samples >= TARGET_RATE * MAX_SECONDS) onAutoStop();
  };
  source.connect(processor);
  processor.connect(ctx.destination);

  const cleanup = () => {
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };
  return {
    async stop() {
      cleanup();
      const all = new Int16Array(Math.min(samples, TARGET_RATE * MAX_SECONDS));
      let offset = 0;
      for (const c of chunks) {
        const n = Math.min(c.length, all.length - offset);
        all.set(c.subarray(0, n), offset);
        offset += n;
        if (offset >= all.length) break;
      }
      return new Blob([all.buffer], { type: "application/octet-stream" });
    },
    cancel: cleanup,
  };
}

export async function playMp3(base64: string, analyser: AnalyserNode): Promise<void> {
  const ctx = audioContext();
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const buffer = await ctx.decodeAudioData(bytes.buffer);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(analyser);
  analyser.connect(ctx.destination);
  return new Promise((resolve) => {
    source.onended = () => resolve();
    source.start();
  });
}

export function makeAnalyser() {
  const a = audioContext().createAnalyser();
  a.fftSize = 512;
  return a;
}
