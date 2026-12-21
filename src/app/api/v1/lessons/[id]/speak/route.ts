import { ApiError, route } from "@/lib/api/session";
import { BillingError, requireVoiceMinutes } from "@/lib/billing/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { addVoiceSeconds } from "@/lib/tutor/lesson";
import { getSpeech } from "@/lib/voice";
import { voiceForUser } from "@/lib/voice/tutor-voice";

// Speaks the lesson's latest tutor message (used for the opening, and after a
// typed answer). It only ever reads out text from this learner's own lesson.
export const POST = route<RouteContext<"/api/v1/lessons/[id]/speak">>(["student", "adult"], async ({ user }, _r, ctx) => {
  const { id } = await ctx.params;
  const voice = await voiceForUser(user.id);
  if (!voice) throw new ApiError(403, "Only a learner can take a lesson.");

  const admin = createAdminClient();
  const { data: lesson } = await admin.from("lessons").select("id, learner_id").eq("id", id).maybeSingle();
  if (!lesson || lesson.learner_id !== voice.learnerId) throw new ApiError(404, "Lesson not found.");
  const { data: last } = await admin
    .from("lesson_turns")
    .select("speaker, text")
    .eq("lesson_id", id)
    .in("speaker", ["tutor", "system"])
    .order("seq", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!last) throw new ApiError(404, "Nothing to say yet.");
  try {
    await requireVoiceMinutes(admin, voice.learnerId);
  } catch (e) {
    if (e instanceof BillingError) throw new ApiError(402, e.message);
    throw e;
  }

  try {
    const spoken = await getSpeech().speak(last.text, voice.voiceId, voice.rate);
    await addVoiceSeconds(id, spoken.seconds);
    return { audio: spoken.audio.toString("base64"), mimeType: spoken.mimeType };
  } catch (e) {
    console.error("speak failed", e);
    throw new ApiError(502, "Voice isn't working right now.");
  }
});
