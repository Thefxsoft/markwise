import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planLesson, type PlannedTopic } from "./planner";
import { buildProfile, type Attempt } from "./profile";
import { effectiveScore, MAX_RECURRING_MISTAKES, nextScore, RECURRING_MISTAKE_COUNT, type Outcome } from "./scores";

// Database side of the learner profile and planner. Always called on the
// server with the service role, after the caller has checked who the learner is.

export async function planForLearner(
  admin: SupabaseClient,
  learnerId: string,
  courseId: string,
  tier: string | null,
  lessonMinutes: number,
): Promise<PlannedTopic[]> {
  const [{ data: topics }, { data: prereqs }, { data: mastery }] = await Promise.all([
    admin.from("topics").select("id, tiers, sort_order").eq("course_id", courseId).eq("status", "live"),
    admin.from("topic_prerequisites").select("topic_id, prerequisite_id"),
    admin.from("mastery").select("topic_id, score, not_covered_yet, last_practised_at").eq("learner_id", learnerId),
  ]);
  return planLesson(
    (topics ?? []).map((t) => ({
      id: t.id,
      sortOrder: t.sort_order,
      tiers: t.tiers ?? [],
      prerequisiteIds: (prereqs ?? []).filter((p) => p.topic_id === t.id).map((p) => p.prerequisite_id),
    })),
    (mastery ?? []).map((m) => ({
      topicId: m.topic_id,
      score: m.score,
      notCoveredYet: m.not_covered_yet,
      lastPractisedAt: m.last_practised_at,
    })),
    { tier, lessonMinutes },
  );
}

export type AttemptInput = {
  learnerId: string;
  topicId: string;
  questionId: string | null;
  lessonId?: string | null;
  diagnosticId?: string | null;
  source: "lesson" | "diagnostic" | "practice";
  outcome: Outcome;
  hintsUsed: number;
  seconds: number | null;
  mistakeItemId?: string | null;
  explanationStyle?: "visual" | "step_by_step" | "real_life" | null;
};

// Records one answered question and moves the topic's mastery score. Faded
// scores are the starting point, so practice after a gap counts from where the
// learner really is.
export async function recordAttempt(admin: SupabaseClient, a: AttemptInput): Promise<number> {
  const { data: current } = await admin
    .from("mastery")
    .select("score, last_practised_at, recurring_mistake_ids")
    .eq("learner_id", a.learnerId)
    .eq("topic_id", a.topicId)
    .maybeSingle();
  const from = current ? effectiveScore(current.score, current.last_practised_at) : 0;
  const score = nextScore(from, a.outcome);

  const { error } = await admin.from("question_attempts").insert({
    learner_id: a.learnerId,
    topic_id: a.topicId,
    question_id: a.questionId,
    lesson_id: a.lessonId ?? null,
    diagnostic_id: a.diagnosticId ?? null,
    source: a.source,
    outcome: a.outcome,
    hints_used: Math.min(3, Math.max(0, Math.round(a.hintsUsed))),
    seconds: a.seconds === null ? null : Math.min(3600, Math.max(0, Math.round(a.seconds))),
    mistake_item_id: a.mistakeItemId ?? null,
    explanation_style: a.explanationStyle ?? null,
    score_after: score,
  });
  if (error) throw error;

  let recurring: string[] = current?.recurring_mistake_ids ?? [];
  if (a.mistakeItemId && !recurring.includes(a.mistakeItemId)) {
    const { count } = await admin
      .from("question_attempts")
      .select("id", { count: "exact", head: true })
      .eq("learner_id", a.learnerId)
      .eq("mistake_item_id", a.mistakeItemId);
    if ((count ?? 0) >= RECURRING_MISTAKE_COUNT) recurring = [a.mistakeItemId, ...recurring].slice(0, MAX_RECURRING_MISTAKES);
  }

  const { error: mErr } = await admin.from("mastery").upsert({
    learner_id: a.learnerId,
    topic_id: a.topicId,
    score,
    not_covered_yet: false,
    last_practised_at: new Date().toISOString(),
    recurring_mistake_ids: recurring,
    updated_at: new Date().toISOString(),
  });
  if (mErr) throw mErr;
  return score;
}

const PROFILE_WINDOW = 60; // most recent answered questions

export async function refreshProfile(admin: SupabaseClient, learnerId: string) {
  const [{ data: rows }, { data: current }] = await Promise.all([
    admin
      .from("question_attempts")
      .select("outcome, hints_used, seconds, explanation_style")
      .eq("learner_id", learnerId)
      .neq("source", "diagnostic")
      .order("created_at", { ascending: false })
      .limit(PROFILE_WINDOW),
    admin.from("learner_profiles").select("explanation_style").eq("learner_id", learnerId).maybeSingle(),
  ]);
  const attempts: Attempt[] = (rows ?? []).map((r) => ({
    outcome: r.outcome,
    hintsUsed: r.hints_used,
    seconds: r.seconds,
    explanationStyle: r.explanation_style,
  }));
  const p = buildProfile(attempts, current?.explanation_style ?? null);
  await admin.from("learner_profiles").upsert({
    learner_id: learnerId,
    avg_seconds_per_question: p.avgSecondsPerQuestion,
    avg_hints_per_question: p.avgHintsPerQuestion,
    explanation_style: p.explanationStyle,
    attempts_counted: p.attemptsCounted,
    updated_at: new Date().toISOString(),
  });
}

export async function hasCompletedDiagnostic(admin: SupabaseClient, enrolmentId: string) {
  const { data } = await admin.from("diagnostics").select("status").eq("enrolment_id", enrolmentId).maybeSingle();
  return data?.status === "completed";
}
