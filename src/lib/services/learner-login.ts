import "server-only";
import { createClient as createSupabase, type Session } from "@supabase/supabase-js";
import { z } from "zod";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { checkPin, LOCKOUT_MINUTES, MAX_PIN_ATTEMPTS } from "@/lib/learner-login";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Result } from "./accounts";

const WRONG = "That username and PIN don't match. Check with your parent if you're stuck.";
const LOCKED = `Too many tries. Wait ${LOCKOUT_MINUTES} minutes or ask your parent.`;

// Checks a child's username and PIN, with lockout after 5 wrong tries, and
// mints a one-time sign-in token for their hidden login. No email is sent.
export async function checkLearnerPin(input: unknown): Promise<Result<{ learnerId: string; tokenHash: string }>> {
  const parsed = z
    .object({ username: z.string().trim().toLowerCase().min(1), pin: z.string().regex(/^\d{6}$/) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: WRONG };
  const { username, pin } = parsed.data;

  const admin = createAdminClient();
  const { data: learner } = await admin
    .from("learners")
    .select("id, auth_user_id, pin_hash, failed_pin_attempts, locked_until")
    .eq("username", username)
    .is("deleted_at", null)
    .maybeSingle();

  // Always run the hash check so unknown usernames take as long as known ones.
  const pinOk = await checkPin(pin, learner?.pin_hash ?? null);
  if (!learner || !learner.auth_user_id) return { ok: false, error: WRONG };
  if (learner.locked_until && new Date(learner.locked_until) > new Date()) return { ok: false, error: LOCKED };

  if (!pinOk) {
    const attempts = learner.failed_pin_attempts + 1;
    const lock = attempts >= MAX_PIN_ATTEMPTS;
    await admin
      .from("learners")
      .update({
        failed_pin_attempts: lock ? 0 : attempts,
        locked_until: lock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000).toISOString() : null,
      })
      .eq("id", learner.id);
    return { ok: false, error: lock ? LOCKED : WRONG };
  }
  await admin.from("learners").update({ failed_pin_attempts: 0, locked_until: null }).eq("id", learner.id);

  const { data: authUser } = await admin.auth.admin.getUserById(learner.auth_user_id);
  const email = authUser?.user?.email;
  if (!email) return { ok: false, error: WRONG };
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !link.properties?.hashed_token) return { ok: false, error: "Something went wrong. Please try again." };
  return { ok: true, learnerId: learner.id, tokenHash: link.properties.hashed_token };
}

// For the apps: redeem the token here and hand back the session tokens, which
// the app keeps in the phone's secure storage. Other devices are signed out.
export async function learnerSessionForApp(input: unknown): Promise<Result<{ session: Session }>> {
  const checked = await checkLearnerPin(input);
  if (!checked.ok) return checked;
  const supabase = createSupabase(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: checked.tokenHash, type: "email" });
  if (error || !data.session) return { ok: false, error: "Something went wrong. Please try again." };
  await supabase.auth.signOut({ scope: "others" });
  await supabase.rpc("log_audit", { p_action: "student_login_app", p_table: "learners", p_row_id: checked.learnerId });
  return { ok: true, session: data.session };
}
