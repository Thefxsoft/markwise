import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendWeeklyReports } from "@/lib/reports/server";
import { textAccountHolder } from "./sms";
import { escalateOverdueFlags } from "@/lib/safety/notify";
import { deleteExpiredAccounts } from "@/lib/services/privacy";
import { pushToUsers } from "./push";
import { londonLabel, upcomingStarts } from "./time";

// The scheduler runs every minute (see /api/cron/tick). Each part is safe to
// run twice: bookings are unique per slot, and reminders are stamped as sent.

const REMINDER_MINUTES = 10;
const NO_SHOW_MINUTES = 5;

type LearnerInfo = {
  id: string;
  first_name: string;
  auth_user_id: string | null;
  account_id: string;
  is_account_holder: boolean;
  stage_code: string;
  stages: { parent_starts_session: boolean } | null;
};

// 1. Book the next 7 days of lessons from each active schedule.
export async function bookUpcoming(admin: SupabaseClient, now = new Date(), learnerId?: string) {
  let q = admin
    .from("schedules")
    .select("id, learner_id, day_of_week, start_time, duration_minutes, learners!inner(stage_code, deleted_at, enrolments(id, is_active))")
    .eq("is_active", true)
    .is("learners.deleted_at", null);
  if (learnerId) q = q.eq("learner_id", learnerId);
  const { data: schedules, error } = await q;
  if (error) throw error;

  const rows = [];
  for (const s of schedules ?? []) {
    const learner = s.learners as unknown as { stage_code: string; enrolments: { id: string; is_active: boolean }[] };
    const enrolment = learner.enrolments.find((e) => e.is_active);
    if (!enrolment) continue;
    for (const start of upcomingStarts(
      [{ scheduleId: s.id, dayOfWeek: s.day_of_week, startTime: s.start_time, durationMinutes: s.duration_minutes }],
      now,
    )) {
      rows.push({
        learner_id: s.learner_id,
        enrolment_id: enrolment.id,
        schedule_id: s.id,
        stage_code: learner.stage_code,
        scheduled_for: start.startsAt.toISOString(),
        duration_minutes: start.durationMinutes,
        status: "scheduled",
      });
    }
  }
  if (!rows.length) return 0;
  const { error: insErr, count } = await admin
    .from("lessons")
    .upsert(rows, { onConflict: "schedule_id,scheduled_for", ignoreDuplicates: true, count: "exact" });
  if (insErr) throw insErr;
  return count ?? rows.length;
}

async function learnersById(admin: SupabaseClient, ids: string[]) {
  if (!ids.length) return new Map<string, LearnerInfo>();
  const { data } = await admin
    .from("learners")
    .select("id, first_name, auth_user_id, account_id, is_account_holder, stage_code, stages(parent_starts_session)")
    .in("id", ids);
  return new Map(((data ?? []) as unknown as LearnerInfo[]).map((l) => [l.id, l]));
}

// 2. Reminder 10 minutes before. For primary, where a parent starts each
// session, the parent is reminded too.
export async function sendReminders(admin: SupabaseClient, now = new Date()) {
  const { data: due } = await admin
    .from("lessons")
    .select("id, learner_id, scheduled_for")
    .eq("status", "scheduled")
    .is("reminder_sent_at", null)
    .lte("scheduled_for", new Date(now.getTime() + REMINDER_MINUTES * 60_000).toISOString())
    .gt("scheduled_for", now.toISOString());
  const learners = await learnersById(admin, [...new Set((due ?? []).map((l) => l.learner_id))]);
  let sent = 0;
  for (const lesson of due ?? []) {
    // Stamp first so a slow push can't cause a second reminder.
    const { data: claimed } = await admin
      .from("lessons")
      .update({ reminder_sent_at: now.toISOString() })
      .eq("id", lesson.id)
      .is("reminder_sent_at", null)
      .select("id");
    if (!claimed?.length) continue;
    const l = learners.get(lesson.learner_id);
    if (!l) continue;
    const at = londonLabel(new Date(lesson.scheduled_for));
    const to = [l.auth_user_id, l.stages?.parent_starts_session && !l.is_account_holder ? l.account_id : null].filter(
      (x): x is string => Boolean(x),
    );
    await pushToUsers(admin, to, {
      title: "Lesson in 10 minutes",
      body: l.stages?.parent_starts_session ? `${l.first_name}'s lesson starts at ${at}.` : `Your lesson starts at ${at}. Tap to get ready.`,
      data: { lessonId: lesson.id, kind: "reminder" },
    }).catch((e) => console.error("reminder push failed", e));
    // Parents who turned on texts get one too, for each child's lesson.
    if (!l.is_account_holder) {
      await textAccountHolder(admin, l.account_id, `Tutaira: ${l.first_name}'s lesson starts at ${at}.`).catch((e) => console.error("reminder text failed", e));
    }
    sent++;
  }
  return sent;
}

// 3. Tell the parent if their child hasn't joined 5 minutes after the start.
export async function alertNoShows(admin: SupabaseClient, now = new Date()) {
  const { data: late } = await admin
    .from("lessons")
    .select("id, learner_id, scheduled_for")
    .eq("status", "scheduled")
    .is("parent_alerted_at", null)
    .lte("scheduled_for", new Date(now.getTime() - NO_SHOW_MINUTES * 60_000).toISOString())
    .gt("scheduled_for", new Date(now.getTime() - 60 * 60_000).toISOString()); // not old ones after downtime
  const learners = await learnersById(admin, [...new Set((late ?? []).map((l) => l.learner_id))]);
  let sent = 0;
  for (const lesson of late ?? []) {
    const { data: claimed } = await admin
      .from("lessons")
      .update({ parent_alerted_at: now.toISOString() })
      .eq("id", lesson.id)
      .is("parent_alerted_at", null)
      .select("id");
    if (!claimed?.length) continue;
    const l = learners.get(lesson.learner_id);
    if (!l || l.is_account_holder) continue; // adults manage themselves
    await pushToUsers(admin, [l.account_id], {
      title: `${l.first_name} hasn't joined yet`,
      body: `Their ${londonLabel(new Date(lesson.scheduled_for))} lesson started 5 minutes ago.`,
      data: { lessonId: lesson.id, kind: "no_show" },
    }).catch((e) => console.error("no-show push failed", e));
    await textAccountHolder(admin, l.account_id, `Tutaira: ${l.first_name} hasn't joined their ${londonLabel(new Date(lesson.scheduled_for))} lesson yet.`).catch((e) =>
      console.error("no-show text failed", e),
    );
    sent++;
  }
  return sent;
}

// 4. A booked lesson nobody joined before it was due to end is missed.
export async function markMissed(admin: SupabaseClient, now = new Date()) {
  const { data: open } = await admin
    .from("lessons")
    .select("id, scheduled_for, duration_minutes")
    .eq("status", "scheduled")
    .lt("scheduled_for", now.toISOString());
  const missed = (open ?? [])
    .filter((l) => new Date(l.scheduled_for).getTime() + (l.duration_minutes ?? 25) * 60_000 < now.getTime())
    .map((l) => l.id);
  if (missed.length) await admin.from("lessons").update({ status: "missed" }).in("id", missed).eq("status", "scheduled");
  return missed.length;
}

export async function tick(admin: SupabaseClient, now = new Date()) {
  const booked = await bookUpcoming(admin, now);
  const reminded = await sendReminders(admin, now);
  const alerted = await alertNoShows(admin, now);
  const missed = await markMissed(admin, now);
  const reports = await sendWeeklyReports(admin, now);
  const escalated = await escalateOverdueFlags(admin, now);
  const deleted = await deleteExpiredAccounts(admin);
  return { booked, reminded, alerted, missed, reports, escalated, deleted };
}
