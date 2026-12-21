import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const DEFAULT_VOICE = "female_1";

// The learner's chosen voice, as the provider's voice id and speaking rate.
export async function voiceForUser(userId: string) {
  const admin = createAdminClient();
  const { data: learner } = await admin.from("learners").select("id, tutor_voice").eq("auth_user_id", userId).maybeSingle();
  if (!learner) return null;
  const { data: voice } = await admin
    .from("tutor_voices")
    .select("provider_voice_id, speaking_rate")
    .eq("code", learner.tutor_voice ?? DEFAULT_VOICE)
    .maybeSingle();
  if (!voice) return null;
  return { learnerId: learner.id as string, voiceId: voice.provider_voice_id as string, rate: Number(voice.speaking_rate) };
}
