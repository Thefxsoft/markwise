import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashPin, isWeakPin, PIN_PATTERN } from "@/lib/learner-login";
import { effectiveScore } from "@/lib/learning/scores";
import { createAdminClient } from "@/lib/supabase/admin";

// Dashboard data for parents and adult learners. Reads go through the caller's
// own client, so row-level security decides what they can see. Writes that
// RLS can't express (resets, PIN changes) check ownership first and then use
// the service role.

export class ServiceError extends Error {}

async function ownsLearner(supabase: SupabaseClient, learnerId: string) {
  const { data } = await supabase.rpc("owns_learner", { p_learner_id: learnerId });
  return data === true;
}

export async function getProgress(supabase: SupabaseClient, learnerId: string) {
  const { data: enrolment } = await supabase
    .from("enrolments")
    .select("id, course_id, tier, current_grade, target_grade, courses(title)")
    .eq("learner_id", learnerId)
    .eq("is_active", true)
    .maybeSingle();
  if (!enrolment) return null;

  const [{ data: topics }, { data: mastery }] = await Promise.all([
    supabase.from("topics").select("id, spec_ref, title, sort_order").eq("course_id", enrolment.course_id).order("sort_order"),
    supabase.from("mastery").select("topic_id, score, not_covered_yet, last_practised_at").eq("learner_id", learnerId),
  ]);
  const m = new Map((mastery ?? []).map((r) => [r.topic_id, r]));
  const now = new Date();
  const rows = (topics ?? []).map((t) => {
    const r = m.get(t.id);
    return {
      topicId: t.id,
      specRef: t.spec_ref,
      title: t.title,
      score: r ? effectiveScore(r.score, r.last_practised_at, now) : null,
      notCoveredYet: r?.not_covered_yet ?? false,
      lastPractisedAt: r?.last_practised_at ?? null,
    };
  });
  const scored = rows.filter((r) => r.score !== null && !r.notCoveredYet);
  const overall = scored.length ? Math.round(scored.reduce((s, r) => s + (r.score ?? 0), 0) / scored.length) : null;
  return {
    course: (enrolment.courses as unknown as { title: string } | null)?.title ?? null,
    tier: enrolment.tier,
    currentGrade: enrolment.current_grade,
    targetGrade: enrolment.target_grade,
    overall,
    topics: rows,
  };
}

// "Not covered yet at school": the planner skips these topics.
export async function setNotCovered(supabase: SupabaseClient, learnerId: string, topicId: string, value: boolean) {
  const { data: learner } = await supabase.from("learners").select("id").eq("id", learnerId).maybeSingle();
  if (!learner) throw new ServiceError("Learner not found.");
  const { data: updated } = await supabase
    .from("mastery")
    .update({ not_covered_yet: value })
    .eq("learner_id", learnerId)
    .eq("topic_id", topicId)
    .select("topic_id");
  if (updated?.length) return;
  // No mastery row yet: create one. The topic must belong to the learner's course.
  const admin = createAdminClient();
  const { data: courses } = await admin.from("enrolments").select("course_id").eq("learner_id", learnerId);
  const { data: ok } = await admin
    .from("topics")
    .select("id")
    .eq("id", topicId)
    .in("course_id", (courses ?? []).map((c) => c.course_id))
    .maybeSingle();
  if (!ok) throw new ServiceError("That topic isn't part of this course.");
  await admin.from("mastery").upsert({ learner_id: learnerId, topic_id: topicId, not_covered_yet: value });
}

export async function listLessons(supabase: SupabaseClient, learnerId: string, before?: string) {
  let q = supabase
    .from("lessons")
    .select("id, status, mode, scheduled_for, started_at, ended_at, summary, confidence, planned_topic_ids")
    .eq("learner_id", learnerId)
    .in("status", ["completed", "missed", "in_progress"])
    .order("created_at", { ascending: false })
    .limit(30);
  if (before) q = q.lt("created_at", before);
  const { data } = await q;
  return (data ?? []).map((l) => ({
    id: l.id,
    status: l.status,
    mode: l.mode,
    scheduledFor: l.scheduled_for,
    startedAt: l.started_at,
    endedAt: l.ended_at,
    minutes: l.started_at && l.ended_at ? Math.max(1, Math.round((+new Date(l.ended_at) - +new Date(l.started_at)) / 60000)) : 0,
    summary: l.summary,
    confidence: l.confidence,
  }));
}

export async function listReports(supabase: SupabaseClient, learnerId?: string) {
  let q = supabase
    .from("weekly_reports")
    .select("id, learner_id, week_start, sent_at, learners(first_name)")
    .not("sent_at", "is", null)
    .order("week_start", { ascending: false })
    .limit(52);
  if (learnerId) q = q.eq("learner_id", learnerId);
  const { data } = await q;
  return (data ?? []).map((r) => ({
    id: r.id,
    learnerId: r.learner_id,
    firstName: (r.learners as unknown as { first_name: string } | null)?.first_name ?? "",
    weekStart: r.week_start,
  }));
}

export async function getReport(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("weekly_reports").select("id, learner_id, week_start, content").eq("id", id).maybeSingle();
  return data ? { id: data.id, learnerId: data.learner_id, weekStart: data.week_start, report: data.content } : null;
}

// Wipes the learning profile so the learner starts again with the quiz.
// Lessons and transcripts are kept; the parent can delete those separately.
export async function resetLearnerProfile(supabase: SupabaseClient, learnerId: string) {
  if (!(await ownsLearner(supabase, learnerId))) throw new ServiceError("Learner not found.");
  const admin = createAdminClient();
  for (const table of ["mastery", "learner_profiles", "question_attempts", "diagnostics"]) {
    const { error } = await admin.from(table).delete().eq("learner_id", learnerId);
    if (error) throw error;
  }
  await supabase.rpc("log_audit", { p_action: "reset_learner_profile", p_table: "learners", p_row_id: learnerId });
}

export async function resetChildPin(supabase: SupabaseClient, learnerId: string, body: Record<string, unknown>) {
  const pin = String(body.pin ?? "");
  if (!PIN_PATTERN.test(pin)) throw new ServiceError("The PIN must be 6 digits.");
  if (pin !== String(body.pinConfirm ?? "")) throw new ServiceError("The two PINs don't match.");
  if (isWeakPin(pin)) throw new ServiceError("That PIN is too easy to guess. Try a less obvious one.");
  if (!(await ownsLearner(supabase, learnerId))) throw new ServiceError("Learner not found.");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("learners")
    .update({ pin_hash: await hashPin(pin), failed_pin_attempts: 0, locked_until: null })
    .eq("id", learnerId)
    .eq("is_account_holder", false)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ServiceError("Only a child's login has a PIN.");
  await supabase.rpc("log_audit", { p_action: "reset_child_pin", p_table: "learners", p_row_id: learnerId });
}
