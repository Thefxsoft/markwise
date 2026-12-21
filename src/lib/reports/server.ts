import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planForLearner } from "@/lib/learning/server";
import { pushToUsers } from "@/lib/scheduling/push";
import { addDays, londonDate, londonToUtc } from "@/lib/scheduling/time";
import { buildReport, reportEmail, type WeeklyReport } from "./build";
import { sendEmail } from "./email";

// Reports go out on Sunday evening for the week starting the Monday before.
const SEND_FROM_HOUR = 17;
const PER_TICK = 25; // keep each scheduler run short

export function weekStartOf(now: Date) {
  const { date, weekday } = londonDate(now);
  return addDays(date, -((weekday + 6) % 7)); // back to Monday
}

type Learner = {
  id: string;
  first_name: string;
  account_id: string;
  is_account_holder: boolean;
  lesson_minutes: number | null;
  stages: { lesson_minutes: number | null } | null;
  enrolments: { id: string; course_id: string; tier: string | null; is_active: boolean }[];
};

export async function buildWeeklyReport(admin: SupabaseClient, learner: Learner, weekStart: string): Promise<WeeklyReport> {
  const from = londonToUtc(weekStart, "00:00");
  const to = londonToUtc(addDays(weekStart, 7), "00:00");
  const nextTo = londonToUtc(addDays(weekStart, 14), "00:00");
  const enrolment = learner.enrolments.find((e) => e.is_active);

  const [{ data: lessons }, { data: attempts }, { data: mastery }, { data: topics }, { data: nextLessons }] = await Promise.all([
    admin
      .from("lessons")
      .select("status, schedule_id, rescheduled_from, started_at, ended_at, scheduled_for, created_at")
      .eq("learner_id", learner.id)
      .or(`and(scheduled_for.gte.${from.toISOString()},scheduled_for.lt.${to.toISOString()}),and(scheduled_for.is.null,created_at.gte.${from.toISOString()},created_at.lt.${to.toISOString()})`),
    admin
      .from("question_attempts")
      .select("topic_id, score_after, created_at")
      .eq("learner_id", learner.id)
      .lt("created_at", to.toISOString())
      .not("score_after", "is", null)
      .order("created_at"),
    admin.from("mastery").select("topic_id, score, not_covered_yet, recurring_mistake_ids").eq("learner_id", learner.id),
    enrolment ? admin.from("topics").select("id, title").eq("course_id", enrolment.course_id) : Promise.resolve({ data: [] }),
    admin
      .from("lessons")
      .select("id", { count: "exact" })
      .eq("learner_id", learner.id)
      .eq("status", "scheduled")
      .gte("scheduled_for", to.toISOString())
      .lt("scheduled_for", nextTo.toISOString()),
  ]);

  const title = new Map((topics ?? []).map((t) => [t.id, t.title as string]));
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  const practised = new Set<string>();
  for (const a of attempts ?? []) {
    const at = new Date(a.created_at);
    if (at < from) before.set(a.topic_id, a.score_after);
    else {
      after.set(a.topic_id, a.score_after);
      practised.add(a.topic_id);
    }
  }
  const mBy = new Map((mastery ?? []).map((m) => [m.topic_id, m]));
  const mistakeIds = [...new Set((mastery ?? []).flatMap((m) => m.recurring_mistake_ids ?? []))].slice(0, 3);
  const { data: mistakes } = mistakeIds.length
    ? await admin.from("content_items").select("title, body").in("id", mistakeIds)
    : { data: [] };

  const plan =
    enrolment && learner
      ? await planForLearner(
          admin,
          learner.id,
          enrolment.course_id,
          enrolment.tier,
          learner.stages?.lesson_minutes ?? learner.lesson_minutes ?? 30,
        )
      : [];

  const lessonMinutes = (l: { started_at: string | null; ended_at: string | null }) =>
    l.started_at && l.ended_at ? Math.max(0, (new Date(l.ended_at).getTime() - new Date(l.started_at).getTime()) / 60_000) : 0;

  return buildReport({
    firstName: learner.first_name,
    forAdult: learner.is_account_holder,
    weekStart,
    lessons: (lessons ?? []).map((l) => ({
      status: l.status,
      scheduled: Boolean(l.schedule_id || l.rescheduled_from),
      minutes: lessonMinutes(l),
    })),
    topics: [...title].map(([id, t]) => ({
      title: t,
      before: before.get(id) ?? null,
      after: after.get(id) ?? before.get(id) ?? mBy.get(id)?.score ?? null,
      practised: practised.has(id),
      notCovered: Boolean(mBy.get(id)?.not_covered_yet),
    })).filter((t) => t.practised || t.after !== null || t.notCovered),
    recurringMistakes: (mistakes ?? []).map((m) => (m.title as string) || (m.body as string).slice(0, 80)),
    nextWeekTopics: plan.map((p) => title.get(p.topicId)).filter((t): t is string => Boolean(t)),
    nextWeekBooked: nextLessons?.length ?? 0,
  });
}

// From Sunday 5pm (UK), build and send any report not yet sent for this week.
export async function sendWeeklyReports(admin: SupabaseClient, now = new Date()) {
  const { weekday } = londonDate(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(now));
  if (weekday !== 0 || hour < SEND_FROM_HOUR) return 0;
  const weekStart = weekStartOf(now);

  const [{ data: learners }, { data: done }] = await Promise.all([
    admin
      .from("learners")
      .select("id, first_name, account_id, is_account_holder, lesson_minutes, stages(lesson_minutes), enrolments!inner(id, course_id, tier, is_active)")
      .is("deleted_at", null)
      .eq("enrolments.is_active", true),
    admin.from("weekly_reports").select("learner_id").eq("week_start", weekStart),
  ]);
  const sent = new Set((done ?? []).map((r) => r.learner_id));
  const todo = ((learners ?? []) as unknown as Learner[]).filter((l) => !sent.has(l.id)).slice(0, PER_TICK);

  let count = 0;
  for (const learner of todo) {
    try {
      const report = await buildWeeklyReport(admin, learner, weekStart);
      // Claim the week first so a second run can't send it twice.
      const { data: row, error } = await admin
        .from("weekly_reports")
        .insert({ learner_id: learner.id, recipient_account_id: learner.account_id, week_start: weekStart, content: report })
        .select("id")
        .single();
      if (error || !row) continue;

      const { data: holder } = await admin.auth.admin.getUserById(learner.account_id);
      const email = holder?.user?.email;
      if (email) await sendEmail(email, reportEmail(report, learner.is_account_holder));
      await pushToUsers(admin, [learner.account_id], {
        title: learner.is_account_holder ? "Your weekly report is ready" : `${learner.first_name}'s weekly report is ready`,
        body: `${report.attendance.attended} of ${report.attendance.booked} lessons this week.`,
        data: { reportId: row.id, kind: "report" },
      }).catch(() => undefined);
      await admin.from("weekly_reports").update({ sent_at: new Date().toISOString() }).eq("id", row.id);
      count++;
    } catch (e) {
      console.error("weekly report failed", learner.id, e);
    }
  }
  return count;
}
