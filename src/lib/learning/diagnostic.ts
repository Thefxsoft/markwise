import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAnswer } from "@/lib/tutor/maths";
import { diagnosticScore } from "./scores";

// The diagnostic quiz on first login: about 15 minutes, up to 15 questions
// across the course. It sets a starting mastery score for each topic. The
// learner can say a topic hasn't been taught at school yet. Answers are
// checked on the server; the learner never sees the answers or solutions.

export const MAX_QUESTIONS = 15;
const TWO_PER_TOPIC_UP_TO = 7; // with few topics, ask two questions each

export class DiagnosticError extends Error {}

export type DiagnosticQuestion = {
  diagnosticId: string;
  index: number;
  total: number;
  questionId: string;
  topicTitle: string;
  body: string;
  marks: number;
};

type Learner = { id: string };

async function learnerFor(admin: SupabaseClient, userId: string): Promise<Learner> {
  const { data } = await admin.from("learners").select("id").eq("auth_user_id", userId).is("deleted_at", null).maybeSingle();
  if (!data) throw new DiagnosticError("Only a learner can take the quiz.");
  return data;
}

async function activeEnrolment(admin: SupabaseClient, learnerId: string) {
  const { data } = await admin
    .from("enrolments")
    .select("id, course_id, tier")
    .eq("learner_id", learnerId)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!data) throw new DiagnosticError("You're not enrolled on a course yet.");
  return data as { id: string; course_id: string; tier: string | null };
}

// Spread picks evenly across the course so the quiz isn't all early topics.
export function spread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  return Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)]);
}

async function pickQuestions(admin: SupabaseClient, courseId: string, tier: string | null) {
  const [{ data: topics }, { data: questions }] = await Promise.all([
    admin.from("topics").select("id, tiers, sort_order").eq("course_id", courseId).eq("status", "live").order("sort_order"),
    admin.from("questions").select("id, topic_id, difficulty, tier").eq("status", "live"),
  ]);
  const eligible = (topics ?? []).filter((t) => !tier || !t.tiers?.length || t.tiers.includes(tier));
  const perTopic = eligible.length <= TWO_PER_TOPIC_UP_TO ? 2 : 1;
  const chosen = spread(eligible, MAX_QUESTIONS);
  const rank = { medium: 0, easy: 1, exam: 2 } as Record<string, number>;
  const ids: string[] = [];
  for (const t of chosen) {
    const qs = (questions ?? [])
      .filter((q) => q.topic_id === t.id && (!tier || !q.tier || q.tier === tier))
      .sort((a, b) => (rank[a.difficulty] ?? 3) - (rank[b.difficulty] ?? 3) || Math.random() - 0.5)
      .slice(0, perTopic);
    ids.push(...qs.map((q) => q.id));
  }
  return ids.slice(0, MAX_QUESTIONS);
}

// Returns the learner's quiz, creating it the first time.
export async function getOrStartDiagnostic(userId: string) {
  const admin = createAdminClient();
  const learner = await learnerFor(admin, userId);
  const enrolment = await activeEnrolment(admin, learner.id);
  const { data: existing } = await admin
    .from("diagnostics")
    .select("id, question_ids, answered, skipped_topic_ids, status")
    .eq("enrolment_id", enrolment.id)
    .maybeSingle();
  if (existing) return existing as Diag;

  const questionIds = await pickQuestions(admin, enrolment.course_id, enrolment.tier);
  if (!questionIds.length) throw new DiagnosticError("The quiz for your course isn't ready yet. Check back soon.");
  const { data, error } = await admin
    .from("diagnostics")
    .insert({ learner_id: learner.id, enrolment_id: enrolment.id, question_ids: questionIds })
    .select("id, question_ids, answered, skipped_topic_ids, status")
    .single();
  if (error || !data) throw new DiagnosticError("Couldn't start the quiz. Please try again.");
  return data as Diag;
}

type Diag = { id: string; question_ids: string[]; answered: number; skipped_topic_ids: string[]; status: string };

async function nextIndex(admin: SupabaseClient, d: Diag) {
  // Skip questions on topics marked "not covered yet".
  let i = d.answered;
  if (!d.skipped_topic_ids.length) return i;
  const { data } = await admin.from("questions").select("id, topic_id").in("id", d.question_ids);
  const topicOf = new Map((data ?? []).map((q) => [q.id, q.topic_id]));
  while (i < d.question_ids.length && d.skipped_topic_ids.includes(topicOf.get(d.question_ids[i]) ?? "")) i++;
  return i;
}

export async function currentQuestion(userId: string): Promise<DiagnosticQuestion | null> {
  const admin = createAdminClient();
  const d = await getOrStartDiagnostic(userId);
  if (d.status === "completed") return null;
  const index = await nextIndex(admin, d);
  if (index >= d.question_ids.length) {
    await finish(admin, d);
    return null;
  }
  const { data: q } = await admin
    .from("questions")
    .select("id, body, marks, topics(title)")
    .eq("id", d.question_ids[index])
    .single();
  if (!q) throw new DiagnosticError("That question is no longer available.");
  return {
    diagnosticId: d.id,
    index,
    total: d.question_ids.length,
    questionId: q.id,
    topicTitle: (q.topics as unknown as { title: string } | null)?.title ?? "",
    body: q.body,
    marks: q.marks,
  };
}

export type QuizAnswer = { kind: "answer"; text: string } | { kind: "dont_know" } | { kind: "not_covered" };

export async function answerQuestion(userId: string, questionId: string, answer: QuizAnswer, seconds: number | null) {
  const admin = createAdminClient();
  const learner = await learnerFor(admin, userId);
  const d = await getOrStartDiagnostic(userId);
  if (d.status === "completed") return;
  const index = await nextIndex(admin, d);
  // Only the question currently on screen can be answered, once.
  if (d.question_ids[index] !== questionId) throw new DiagnosticError("That question has already been answered.");

  const { data: q } = await admin.from("questions").select("id, topic_id, answer").eq("id", questionId).single();
  if (!q) throw new DiagnosticError("That question is no longer available.");

  let outcome: "correct_no_hints" | "incorrect" | "not_covered" = "incorrect";
  if (answer.kind === "not_covered") outcome = "not_covered";
  else if (answer.kind === "answer") {
    const result = checkAnswer(answer.text.slice(0, 200), q.answer);
    outcome = result === "correct" ? "correct_no_hints" : "incorrect";
    if (result === "unsure") {
      await admin.from("flags").insert({
        kind: "teacher_review",
        raised_by: "tutor",
        learner_id: learner.id,
        question_id: q.id,
        reason: "Diagnostic quiz: the answer checker couldn't decide. Counted as not correct.",
      });
    }
  }

  await admin.from("question_attempts").insert({
    learner_id: learner.id,
    topic_id: q.topic_id,
    question_id: q.id,
    diagnostic_id: d.id,
    source: "diagnostic",
    outcome,
    hints_used: 0,
    seconds: seconds === null ? null : Math.min(3600, Math.max(0, Math.round(seconds))),
  });

  const skipped = outcome === "not_covered" ? [...new Set([...d.skipped_topic_ids, q.topic_id])] : d.skipped_topic_ids;
  // Guard against a double submit: only move on from the index we read.
  await admin
    .from("diagnostics")
    .update({ answered: index + 1, skipped_topic_ids: skipped })
    .eq("id", d.id)
    .eq("answered", d.answered);
}

async function finish(admin: SupabaseClient, d: Diag) {
  const { data: attempts } = await admin
    .from("question_attempts")
    .select("topic_id, outcome")
    .eq("diagnostic_id", d.id);
  const { data: diag } = await admin.from("diagnostics").select("learner_id").eq("id", d.id).single();
  if (!diag) return;

  const byTopic = new Map<string, { asked: number; correct: number; notCovered: boolean }>();
  for (const a of attempts ?? []) {
    const t = byTopic.get(a.topic_id) ?? { asked: 0, correct: 0, notCovered: false };
    if (a.outcome === "not_covered") t.notCovered = true;
    else {
      t.asked++;
      if (a.outcome === "correct_no_hints") t.correct++;
    }
    byTopic.set(a.topic_id, t);
  }
  const now = new Date().toISOString();
  const rows = [...byTopic].map(([topicId, t]) => ({
    learner_id: diag.learner_id,
    topic_id: topicId,
    score: t.notCovered ? 0 : diagnosticScore(t.correct, t.asked),
    not_covered_yet: t.notCovered,
    last_practised_at: t.notCovered ? null : now,
    updated_at: now,
  }));
  if (rows.length) await admin.from("mastery").upsert(rows);
  // Record each topic's starting score on its quiz answers, for reports.
  for (const r of rows) {
    await admin.from("question_attempts").update({ score_after: r.score }).eq("diagnostic_id", d.id).eq("topic_id", r.topic_id);
  }
  await admin.from("diagnostics").update({ status: "completed", completed_at: now }).eq("id", d.id).eq("status", "in_progress");
}

export async function diagnosticResults(userId: string) {
  const admin = createAdminClient();
  const learner = await learnerFor(admin, userId);
  const { data } = await admin
    .from("mastery")
    .select("score, not_covered_yet, topics(title, sort_order)")
    .eq("learner_id", learner.id);
  return (data ?? [])
    .map((m) => ({
      title: (m.topics as unknown as { title: string } | null)?.title ?? "",
      order: (m.topics as unknown as { sort_order: number } | null)?.sort_order ?? 0,
      score: m.score,
      notCovered: m.not_covered_yet,
    }))
    .sort((a, b) => a.order - b.order);
}
