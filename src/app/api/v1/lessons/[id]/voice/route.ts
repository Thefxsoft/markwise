import { ApiError, route } from "@/lib/api/session";
import { BillingError, requireVoiceMinutes } from "@/lib/billing/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { addVoiceSeconds, LessonError, takeTurn } from "@/lib/tutor/lesson";
import { getSpeech } from "@/lib/voice";
import { voiceForUser } from "@/lib/voice/tutor-voice";
import { audioFormatFrom, MAX_RECORDING_SECONDS, SAMPLE_RATE, type AudioInput } from "@/lib/voice/types";

const MIN_BYTES = 2000; // shorter is a mis-tap
const MAX_BYTES = 48_000 * 2 * MAX_RECORDING_SECONDS + 1024; // a minute of raw 48 kHz PCM, the largest we accept

function wavSampleRate(data: Buffer) {
  return data.length > 28 && data.toString("ascii", 0, 4) === "RIFF" ? data.readUInt32LE(24) : null;
}

// One spoken turn: the learner's recording in, the tutor's reply out as text
// (captions) and MP3. The website and the apps send raw 16-bit mono PCM
// (application/octet-stream, with X-Sample-Rate when it isn't 16 kHz); WAV and
// Opus are accepted too. The audio is
// transcribed and then dropped; only the text is kept.
export const POST = route<RouteContext<"/api/v1/lessons/[id]/voice">>(["student", "adult"], async ({ user }, request, ctx) => {
  const { id } = await ctx.params;
  const format = audioFormatFrom(request.headers.get("content-type"));
  if (!format) throw new ApiError(415, "That recording format isn't supported.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) throw new ApiError(413, "That recording is too long.");

  let data: Buffer | null = Buffer.from(await request.arrayBuffer());
  if (data.length > MAX_BYTES) throw new ApiError(413, "That recording is too long.");
  if (data.length < MIN_BYTES) throw new ApiError(400, "I didn't hear anything. Tap the microphone and try again.");

  const sampleRate =
    format === "pcm16"
      ? Number(request.headers.get("x-sample-rate") ?? SAMPLE_RATE)
      : format === "wav"
        ? wavSampleRate(data)
        : Number(request.headers.get("x-sample-rate") ?? 48000);
  if (!sampleRate || sampleRate < 8000 || sampleRate > 48000) throw new ApiError(400, "That recording format isn't supported.");
  if (format === "pcm16" && data.length > sampleRate * 2 * MAX_RECORDING_SECONDS) throw new ApiError(413, "That recording is too long.");

  const voice = await voiceForUser(user.id);
  if (!voice) throw new ApiError(403, "Only a learner can take a lesson.");
  // 402 tells the app this month's voice hours are used up: switch to typing.
  try {
    await requireVoiceMinutes(createAdminClient(), voice.learnerId);
  } catch (e) {
    if (e instanceof BillingError) throw new ApiError(402, e.message);
    throw e;
  }

  try {
    const speech = getSpeech();
    let audio: AudioInput | null = { format, data, sampleRate };
    data = null;
    const heard = await speech.transcribe(audio);
    audio = null; // drop the audio as soon as it is transcribed
    if (!heard.text) {
      await addVoiceSeconds(id, heard.seconds);
      throw new ApiError(422, "Sorry, I didn't catch that. Try again, or type your answer.");
    }

    const turn = await takeTurn(user.id, id, heard.text, { voiceSeconds: heard.seconds });
    const spoken = await speech.speak(turn.tutorText, voice.voiceId, voice.rate);
    await addVoiceSeconds(id, spoken.seconds);

    return {
      learnerText: heard.text,
      tutorText: turn.tutorText,
      ended: turn.ended,
      safeguarding: turn.safeguarding ?? null,
      audio: spoken.audio.toString("base64"),
      mimeType: spoken.mimeType,
    };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof LessonError) throw new ApiError(400, e.message);
    console.error("voice turn failed", e);
    throw new ApiError(502, "Voice isn't working right now. You can keep going by typing.");
  }
});
