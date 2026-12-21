import { NextResponse } from "next/server";
import { fail } from "@/lib/api/session";
import { learnerSessionForApp } from "@/lib/services/learner-login";

// Child sign-in for the apps: { username, pin } -> Supabase session tokens.
// Wrong PINs count towards the 5-try lockout.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "That request wasn't valid.");
  }
  const res = await learnerSessionForApp(body);
  if (!res.ok) return fail(401, res.error);
  const { access_token, refresh_token, expires_at } = res.session;
  return NextResponse.json({ access_token, refresh_token, expires_at });
}
