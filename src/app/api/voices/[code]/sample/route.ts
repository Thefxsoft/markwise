import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSpeech } from "@/lib/voice";

// A short fixed sentence so a learner can hear a voice before choosing it.
export async function POST(request: NextRequest, ctx: RouteContext<"/api/voices/[code]/sample">) {
  const { code } = await ctx.params;
  const { user, role } = await getSession();
  if (!user || (role !== "student" && role !== "adult")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const admin = createAdminClient();
  const asked = request.nextUrl.searchParams.get("name") ?? "";
  const [{ data: voice }, { data: name }] = await Promise.all([
    admin.from("tutor_voices").select("provider_voice_id, speaking_rate").eq("code", code).eq("is_live", true).maybeSingle(),
    admin.from("tutor_names").select("name").eq("name", asked).maybeSingle(),
  ]);
  if (!voice) return NextResponse.json({ error: "Unknown voice." }, { status: 404 });

  const text = `Hi, I'm ${name?.name ?? "your tutor"}, your AI tutor. Let's work through this together, one step at a time.`;
  try {
    const spoken = await getSpeech().speak(text, voice.provider_voice_id, Number(voice.speaking_rate));
    return NextResponse.json({ audio: spoken.audio.toString("base64"), mimeType: spoken.mimeType });
  } catch (e) {
    console.error("voice sample failed", e);
    return NextResponse.json({ error: "Voice samples aren't working right now." }, { status: 502 });
  }
}
