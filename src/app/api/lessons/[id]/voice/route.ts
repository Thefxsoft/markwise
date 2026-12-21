import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { addVoiceSeconds, LessonError, takeTurn } from "@/lib/tutor/lesson";
import { getSpeech } from "@/lib/voice";
import { voiceForUser } from "@/lib/voice/tutor-voice";
import { MAX_RECORDING_SECONDS, SAMPLE_RATE } from "@/lib/voice/types";

const MIN_BYTES = SAMPLE_RATE * 2 * 0.3; // under 0.3 s is a mis-tap
const MAX_BYTES = SAMPLE_RATE * 2 * MAX_RECORDING_SECONDS;

// One spoken turn: the learner's audio (16 kHz mono 16-bit PCM) in, the
// tutor's reply out as text (captions) and MP3. The audio is transcribed and
// then dropped; only the text is kept.
export async function POST(request: NextRequest, ctx: RouteContext<"/api/lessons/[id]/voice">) {
  const { id } = await ctx.params;
  const { user, role } = await getSession();
  if (!user || (role !== "student" && role !== "adult")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return NextResponse.json({ error: "That recording is too long." }, { status: 413 });
  let pcm: Buffer | null = Buffer.from(await request.arrayBuffer());
  if (pcm.length > MAX_BYTES) return NextResponse.json({ error: "That recording is too long." }, { status: 413 });
  if (pcm.length < MIN_BYTES) return NextResponse.json({ error: "I didn't hear anything. Tap the microphone and try again." }, { status: 400 });

  const voice = await voiceForUser(user.id);
  if (!voice) return NextResponse.json({ error: "Only a learner can take a lesson." }, { status: 403 });

  try {
    const speech = getSpeech();
    const heard = await speech.transcribe(pcm);
    pcm = null; // drop the audio as soon as it is transcribed
    if (!heard.text) {
      await addVoiceSeconds(id, heard.seconds);
      return NextResponse.json({ error: "Sorry, I didn't catch that. Try again, or type your answer." }, { status: 422 });
    }

    const turn = await takeTurn(user.id, id, heard.text, { voiceSeconds: heard.seconds });
    const spoken = await speech.speak(turn.tutorText, voice.voiceId, voice.rate);
    await addVoiceSeconds(id, spoken.seconds);

    return NextResponse.json({
      learnerText: heard.text,
      tutorText: turn.tutorText,
      ended: turn.ended,
      safeguarding: turn.safeguarding ?? null,
      audio: spoken.audio.toString("base64"),
      mimeType: spoken.mimeType,
    });
  } catch (e) {
    if (e instanceof LessonError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("voice turn failed", e);
    return NextResponse.json({ error: "Voice isn't working right now. You can keep going by typing." }, { status: 502 });
  }
}
