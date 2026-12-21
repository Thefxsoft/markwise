import "server-only";
import { SpeechClient } from "@google-cloud/speech";
import { TextToSpeechClient } from "@google-cloud/text-to-speech";
import { estimateSpeechSeconds, pcmSeconds, speakable, type AudioInput, type SpeechProvider } from "./types";

const ENCODING = { pcm16: "LINEAR16", wav: "LINEAR16", webm_opus: "WEBM_OPUS", ogg_opus: "OGG_OPUS" } as const;

// Google Cloud Speech-to-Text and Text-to-Speech on EU endpoints.
// Credentials: GOOGLE_CLOUD_CREDENTIALS (service account JSON, for hosting) or
// GOOGLE_APPLICATION_CREDENTIALS (path to the JSON file, for local work).
function clientOptions(apiEndpoint: string) {
  const json = process.env.GOOGLE_CLOUD_CREDENTIALS;
  return {
    apiEndpoint,
    fallback: "rest" as const, // plain HTTPS, works on serverless hosts
    ...(json ? { credentials: JSON.parse(json), projectId: JSON.parse(json).project_id } : {}),
  };
}

export class GoogleSpeech implements SpeechProvider {
  readonly name = "google";
  private stt = new SpeechClient(clientOptions(process.env.GOOGLE_SPEECH_ENDPOINT ?? "eu-speech.googleapis.com"));
  private tts = new TextToSpeechClient(clientOptions(process.env.GOOGLE_TTS_ENDPOINT ?? "eu-texttospeech.googleapis.com"));

  async transcribe(audio: AudioInput) {
    const [response] = await this.stt.recognize({
      config: {
        encoding: ENCODING[audio.format],
        sampleRateHertz: audio.sampleRate,
        languageCode: "en-GB",
        model: "latest_short",
        enableAutomaticPunctuation: true,
        // Maths words the recogniser should prefer.
        speechContexts: [{ phrases: ["numerator", "denominator", "fraction", "over", "squared", "cubed", "equals", "minus", "times"] }],
      },
      audio: { content: audio.data.toString("base64") },
    });
    const text = (response.results ?? [])
      .map((r) => r.alternatives?.[0]?.transcript ?? "")
      .join(" ")
      .trim();
    // Length of the recording: exact for raw PCM, from Google's billing otherwise.
    const billed = response.totalBilledTime;
    const seconds =
      audio.format === "pcm16"
        ? pcmSeconds(audio.data, audio.sampleRate)
        : billed
          ? Number(billed.seconds ?? 0) + (billed.nanos ?? 0) / 1e9
          : audio.data.length / 8000; // about 64 kbit/s
    return { text, seconds };
  }

  async speak(text: string, voiceId: string, speakingRate: number) {
    const clean = speakable(text);
    const [response] = await this.tts.synthesizeSpeech({
      input: { text: clean },
      voice: { languageCode: "en-GB", name: voiceId },
      audioConfig: { audioEncoding: "MP3", speakingRate },
    });
    const audio = Buffer.from(response.audioContent as Uint8Array);
    return { audio, mimeType: "audio/mpeg", seconds: estimateSpeechSeconds(clean, speakingRate) };
  }
}
