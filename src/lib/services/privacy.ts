import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

// Export and delete, from the account holder's privacy screen. Everything here
// runs as the service role after the caller's ownership has been checked.

export class PrivacyError extends Error {}

const CONFIRM = "DELETE";

// Everything held about an account and its learners. Left out: PIN hashes,
// AI replay data, moderation results and safeguarding flags (a concern may be
// about home; requests for those go through the safeguarding lead).
export async function exportAccount(accountId: string) {
  const admin = createAdminClient();
  const [{ data: account }, { data: consents }, { data: learners }, { data: subscription }, { data: topups }] = await Promise.all([
    admin.from("accounts").select("id, kind, display_name, created_at").eq("id", accountId).single(),
    admin.from("consents").select("kind, version, created_at").eq("account_id", accountId),
    admin
      .from("learners")
      .select("id, is_account_holder, first_name, stage_code, year_group, username, tutor_character, tutor_voice, tutor_name, lesson_minutes, created_at")
      .eq("account_id", accountId),
    admin.from("subscriptions").select("plan, billing_interval, status, store, trial_ends_at, current_period_end, extra_children, created_at").eq("account_id", accountId).maybeSingle(),
    admin.from("voice_topups").select("minutes, purchased_at").eq("account_id", accountId),
  ]);
  const { data: auth } = await admin.auth.admin.getUserById(accountId);

  const out = [];
  for (const l of learners ?? []) {
    const [enrolments, schedules, lessons, mastery, profile, attempts, reports] = await Promise.all([
      admin.from("enrolments").select("tier, current_grade, target_grade, goal, is_active, created_at, courses(name)").eq("learner_id", l.id),
      admin.from("schedules").select("day_of_week, start_time, duration_minutes").eq("learner_id", l.id),
      admin
        .from("lessons")
        .select("id, status, mode, scheduled_for, started_at, ended_at, summary, confidence, voice_seconds, lesson_turns(seq, speaker, text, created_at)")
        .eq("learner_id", l.id)
        .order("created_at"),
      admin.from("mastery").select("score, not_covered_yet, last_practised_at, topics(spec_ref, title)").eq("learner_id", l.id),
      admin.from("learner_profiles").select("avg_seconds_per_question, avg_hints_per_question, explanation_style, updated_at").eq("learner_id", l.id).maybeSingle(),
      admin.from("question_attempts").select("source, outcome, hints_used, seconds, created_at, topics(title)").eq("learner_id", l.id).order("created_at"),
      admin.from("weekly_reports").select("week_start, content, sent_at").eq("learner_id", l.id).order("week_start"),
    ]);
    out.push({
      ...l,
      enrolments: enrolments.data ?? [],
      schedule: schedules.data ?? [],
      lessons: (lessons.data ?? []).map((x) => ({
        ...x,
        lesson_turns: ((x.lesson_turns ?? []) as { seq: number }[]).sort((a, b) => a.seq - b.seq),
      })),
      topic_scores: mastery.data ?? [],
      learning_profile: profile.data ?? null,
      answers: attempts.data ?? [],
      weekly_reports: reports.data ?? [],
    });
  }

  return {
    exported_at: new Date().toISOString(),
    note: "Everything Markwise holds about this account. Audio is never stored. Payment card details are held by Apple or Google, not by Markwise.",
    account: { ...account, email: auth.user?.email ?? null },
    consents: consents ?? [],
    subscription: subscription ?? null,
    voice_topups: topups ?? [],
    learners: out,
  };
}

async function forgetAtRevenueCat(accountId: string) {
  const key = process.env.REVENUECAT_SECRET_KEY;
  if (!key) return;
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(accountId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!res.ok && res.status !== 404) console.error("RevenueCat delete failed", res.status);
}

async function deleteAuthUser(admin: SupabaseClient, id: string | null) {
  if (!id) return;
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error && !/not.?found/i.test(error.message)) throw error;
}

// A parent removes one child: their login, lessons, transcripts, scores and reports.
export async function deleteChild(supabase: SupabaseClient, learnerId: string, confirm: unknown) {
  if (confirm !== CONFIRM) throw new PrivacyError(`Type ${CONFIRM} to confirm.`);
  const { data: owns } = await supabase.rpc("owns_learner", { p_learner_id: learnerId });
  if (owns !== true) throw new PrivacyError("Learner not found.");
  const admin = createAdminClient();
  const { data: learner } = await admin.from("learners").select("auth_user_id, is_account_holder").eq("id", learnerId).single();
  if (learner!.is_account_holder) throw new PrivacyError("To remove your own data, delete the whole account.");
  await supabase.rpc("log_audit", { p_action: "delete_child", p_table: "learners", p_row_id: learnerId });
  const { error } = await admin.from("learners").delete().eq("id", learnerId);
  if (error) throw error;
  await deleteAuthUser(admin, learner!.auth_user_id);
}

// Deletes the account, every learner on it and all their data. The store
// subscription itself has to be cancelled in the App Store or Google Play.
export async function deleteAccount(accountId: string, confirm: unknown) {
  if (confirm !== CONFIRM) throw new PrivacyError(`Type ${CONFIRM} to confirm.`);
  await purgeAccount(createAdminClient(), accountId);
}

export async function purgeAccount(admin: SupabaseClient, accountId: string) {
  const { data: learners } = await admin.from("learners").select("auth_user_id, is_account_holder").eq("account_id", accountId);
  // Children's logins first; then the account holder, which cascades to everything else.
  for (const l of learners ?? []) if (!l.is_account_holder) await deleteAuthUser(admin, l.auth_user_id);
  await deleteAuthUser(admin, accountId);
  await forgetAtRevenueCat(accountId);
}

// Run by the scheduler: data goes 12 months after the subscription ends.
export async function deleteExpiredAccounts(admin: SupabaseClient) {
  const { data } = await admin.rpc("accounts_due_for_deletion", { p_limit: 5 });
  let deleted = 0;
  for (const id of (data ?? []) as string[]) {
    try {
      await purgeAccount(admin, id);
      deleted++;
    } catch (e) {
      console.error("retention delete failed", id, e);
    }
  }
  return deleted;
}
