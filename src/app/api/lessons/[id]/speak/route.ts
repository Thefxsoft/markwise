import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { addVoiceSeconds } from "@/lib/tutor/lesson";
import { getSpeech } from "@/lib/voice";
import { voiceForUser } from "@/lib/voice/tutor-voice";

// Speaks the lesson's latest tutor message (used for the opening, and after a
// typed answer). It only ever reads out text from this learner's own lesson.
export async function POST(_request: NextRequest, ctx: RouteContext<"/api/lessons/[id]/speak">) {
  const { id } = await ctx.params;
  const { user, role } = await getSession();
  if (!user || (role !== "student" && role !== "adult")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const voice = await voiceForUser(user.id);
  if (!voice) return NextResponse.json({ error: "Only a learner can take a lesson." }, { status: 403 });

  const admin = createAdminClient();
  const { data: lesson } = await admin.from("lessons").select("id, learner_id").eq("id", id).maybeSingle();
  if (!lesson || lesson.learner_id !== voice.learnerId) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  const { data: last } = await admin
    .from("lesson_turns")
    .select("speaker, text")
    .eq("lesson_id", id)
    .in("speaker", ["tutor", "system"])
    .order("seq", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!last) return NextResponse.json({ error: "Nothing to say yet." }, { status: 404 });

  try {
    const spoken = await getSpeech().speak(last.text, voice.voiceId, voice.rate);
    await addVoiceSeconds(id, spoken.seconds);
    return NextResponse.json({ audio: spoken.audio.toString("base64"), mimeType: spoken.mimeType });
  } catch (e) {
    console.error("speak failed", e);
    return NextResponse.json({ error: "Voice isn't working right now." }, { status: 502 });
  }
}
