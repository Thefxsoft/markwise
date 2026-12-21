import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { tick } from "@/lib/scheduling/scheduler";
import { createAdminClient } from "@/lib/supabase/admin";

// Runs every minute (vercel.json, or any scheduler that can send the secret):
// books the week's lessons, sends reminders, tells parents about no-shows and
// marks missed lessons.
function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  try {
    return NextResponse.json(await tick(createAdminClient()));
  } catch (e) {
    console.error("scheduler tick failed", e);
    return NextResponse.json({ error: "Tick failed." }, { status: 500 });
  }
}
