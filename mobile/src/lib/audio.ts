import {
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
  type AudioPlayer,
  type AudioStreamBuffer,
} from "expo-audio";
import { File, Paths } from "expo-file-system";
import { useCallback, useRef, useState } from "react";

// Microphone capture for one spoken turn. Audio is kept in memory only and
// sent as raw 16-bit mono PCM; the server transcribes it and drops it. Nothing
// is written to the phone.
const MAX_SECONDS = 60;

export function useTurnRecorder() {
  const chunks = useRef<ArrayBuffer[]>([]);
  const rate = useRef(16000);
  const bytes = useRef(0);
  const [level, setLevel] = useState(0);

  const onBuffer = useCallback((b: AudioStreamBuffer) => {
    rate.current = b.sampleRate;
    if (bytes.current > rate.current * 2 * MAX_SECONDS) return;
    // Keep the first channel only (mono), as 16-bit samples.
    const all = new Int16Array(b.data);
    const mono = b.channels > 1 ? all.filter((_, i) => i % b.channels === 0) : all;
    chunks.current.push(mono.slice().buffer);
    bytes.current += mono.byteLength;
    let sum = 0;
    for (let i = 0; i < mono.length; i += 8) sum += (mono[i] / 32768) ** 2;
    setLevel(Math.min(1, Math.sqrt(sum / Math.max(1, mono.length / 8)) * 4));
  }, []);

  const { stream, isStreaming } = useAudioStream({ sampleRate: 16000, channels: 1, encoding: "int16", onBuffer });

  const start = useCallback(async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) throw new Error("Markwise needs the microphone for voice lessons. You can turn it on in Settings, or type instead.");
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    chunks.current = [];
    bytes.current = 0;
    await stream.start();
  }, [stream]);

  // Stops and returns the recording, joined into one buffer.
  const stop = useCallback(async () => {
    stream.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setLevel(0);
    const out = new Uint8Array(bytes.current);
    let at = 0;
    for (const c of chunks.current) {
      out.set(new Uint8Array(c), at);
      at += c.byteLength;
    }
    chunks.current = [];
    bytes.current = 0;
    return { pcm: out.buffer, sampleRate: rate.current };
  }, [stream]);

  const cancel = useCallback(() => {
    if (stream.isStreaming) stream.stop();
    chunks.current = [];
    bytes.current = 0;
  }, [stream]);

  return { start, stop, cancel, recording: isStreaming, level };
}

function base64ToBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Plays the tutor's MP3 reply. Reports loudness for lip-sync and resolves
// when it finishes. The temporary file is deleted afterwards.
export async function playTutorAudio(base64: string, onLevel: (level: number) => void): Promise<void> {
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  const file = new File(Paths.cache, `tutor-${Date.now()}.mp3`);
  file.write(base64ToBytes(base64));
  let player: AudioPlayer | null = createAudioPlayer({ uri: file.uri });
  try {
    player.setAudioSamplingEnabled(true);
  } catch {
    // Sampling isn't available on every device; the mouth simply stays still.
  }
  return new Promise((resolve) => {
    const done = () => {
      onLevel(0);
      sampleSub.remove();
      statusSub.remove();
      player?.remove();
      player = null;
      try {
        file.delete();
      } catch {
        // already gone
      }
      resolve();
    };
    const sampleSub = player!.addListener("audioSampleUpdate", (sample) => {
      const frames = sample.channels[0]?.frames ?? [];
      let sum = 0;
      for (let i = 0; i < frames.length; i += 4) sum += frames[i] ** 2;
      onLevel(Math.min(1, Math.sqrt(sum / Math.max(1, frames.length / 4)) * 4));
    });
    const statusSub = player!.addListener("playbackStatusUpdate", (status) => {
      if (status.didJustFinish) done();
    });
    player!.play();
  });
}
