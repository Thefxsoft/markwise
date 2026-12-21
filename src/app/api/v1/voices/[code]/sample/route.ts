import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, route } from "@/lib/api/session";
import { getSpeech } from "@/lib/voice";

// A short fixed sentence so a learner can hear a voice before choosing it.
export const POST = route<RouteContext<"/api/v1/voices/[code]/sample">>(["student", "adult"], async (_s, request, ctx) => {
  const { code } = await ctx.params;
  const admin = createAdminClient();
  const asked = new URL(request.url).searchParams.get("name") ?? "";
  const [{ data: voice }, { data: name }] = await Promise.all([
    admin.from("tutor_voices").select("provider_voice_id, speaking_rate").eq("code", code).eq("is_live", true).maybeSingle(),
    admin.from("tutor_names").select("name").eq("name", asked).maybeSingle(),
  ]);
  if (!voice) throw new ApiError(404, "Unknown voice.");

  const text = `Hi, I'm ${name?.name ?? "your tutor"}, your AI tutor. Let's work through this together, one step at a time.`;
  try {
    const spoken = await getSpeech().speak(text, voice.provider_voice_id, Number(voice.speaking_rate));
    return { audio: spoken.audio.toString("base64"), mimeType: spoken.mimeType };
  } catch (e) {
    console.error("voice sample failed", e);
    throw new ApiError(502, "Voice samples aren't working right now.");
  }
});
