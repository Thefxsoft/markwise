import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BillingError, requireLessonAccess } from "@/lib/billing/server";
import { hasCompletedDiagnostic, planForLearner, refreshProfile } from "@/lib/learning/server";
import type { PlannedTopic } from "@/lib/learning/planner";
import { getModerator, ModerationUnavailable, type Moderator, type Verdict } from "@/lib/moderation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTutorLLM } from "./llm";
import type { TutorLLM } from "./llm/types";
import { costPence } from "./pricing";
import { buildSystemPrompt, turnNote } from "./prompt";
import { mentionsHarm, safeguardingScript, type Helpline } from "./safeguarding";
import { createToolRunner, raiseSafeguardingFlag, TOOL_SPECS } from "./tools";

export const MAX_MESSAGE_LENGTH = 1000;
const OPEN_LESSON = "(The learner has joined. Open the lesson: greet them briefly by first name and start the recap.)";
const DEFAULT_TUTOR_NAME = "Your tutor";
const DEFAULT_ADULT_MINUTES = 30;
// How long past the planned end a lesson may run before it is closed.
const OVERRUN_MINUTES = 10;
// A booked lesson can be joined this early.
const EARLY_JOIN_MINUTES = 15;

export class LessonError extends Error {}

export type TurnResult = {
  tutorText: string;
  ended: boolean;
  safeguarding?: { helplines: Helpline[] };
};

type LearnerRow = {
  id: string;
  first_name: string;
  year_group: number | null;
  is_account_holder: boolean;
  stage_code: string;
  tutor_name: string | null;
  lesson_minutes: number | null;
};

async function loadLearnerForUser(admin: SupabaseClient, userId: string): Promise<LearnerRow> {
  const { data } = await admin
    .from("learners")
    .select("id, first_name, year_group, is_account_holder, stage_code, tutor_name, lesson_minutes")
    .eq("auth_user_id", userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) throw new LessonError("Only a learner can take a lesson.");
  return data;
}

// No lessons between 10pm and 6am, UK time.
function isQuietHours(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/London" }).format(now));
  return hour >= 22 || hour < 6;
}

async function lessonMinutesFor(admin: SupabaseClient, learner: LearnerRow) {
  const { data: stage } = await admin.from("stages").select("lesson_minutes").eq("code", learner.stage_code).maybeSingle();
  return stage?.lesson_minutes ?? learner.lesson_minutes ?? DEFAULT_ADULT_MINUTES;
}

export async function startTextLesson(userId: string, llm: TutorLLM = getTutorLLM()) {
  const admin = createAdminClient();
  const learner = await loadLearnerForUser(admin, userId);
  if (isQuietHours()) throw new LessonError("Lessons run between 6am and 10pm. See you in the morning!");

  const { data: open } = await admin
    .from("lessons")
    .select("id")
    .eq("learner_id", learner.id)
    .eq("status", "in_progress")
    .maybeSingle();
  if (open) return { lessonId: open.id as string, resumed: true };

  try {
    await requireLessonAccess(admin, learner.id);
  } catch (e) {
    if (e instanceof BillingError) throw new LessonError(e.message);
    throw e;
  }

  const { data: enrolment } = await admin
    .from("enrolments")
    .select("id, course_id, tier")
    .eq("learner_id", learner.id)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!enrolment) throw new LessonError("You're not enrolled on a course yet.");
  if (!(await hasCompletedDiagnostic(admin, enrolment.id))) {
    throw new LessonError("Take your starting quiz first, so your tutor knows where to begin.");
  }

  const plan = await planForLearner(admin, learner.id, enrolment.course_id, enrolment.tier, await lessonMinutesFor(admin, learner));
  const topicIds = plan.map((p) => p.topicId);
  if (!topicIds.length) throw new LessonError("Lessons for your course aren't ready yet. Check back soon.");

  // Use the booked lesson if one is due (from 15 minutes before its start
  // until its end); otherwise this is an extra lesson.
  const now = new Date();
  const { data: booked } = await admin
    .from("lessons")
    .select("id, scheduled_for, duration_minutes")
    .eq("learner_id", learner.id)
    .eq("status", "scheduled")
    .lte("scheduled_for", new Date(now.getTime() + EARLY_JOIN_MINUTES * 60_000).toISOString())
    .gte("scheduled_for", new Date(now.getTime() - 90 * 60_000).toISOString())
    .order("scheduled_for")
    .limit(1)
    .maybeSingle();
  const dueBooking =
    booked && new Date(booked.scheduled_for).getTime() + (booked.duration_minutes ?? 25) * 60_000 > now.getTime() ? booked : null;

  const fields = {
    enrolment_id: enrolment.id,
    mode: "text",
    status: "in_progress",
    started_at: now.toISOString(),
    planned_topic_ids: topicIds,
    plan,
    model: llm.model,
  };
  const { data: lesson, error } = dueBooking
    ? await admin.from("lessons").update(fields).eq("id", dueBooking.id).eq("status", "scheduled").select("id").single()
    : await admin
        .from("lessons")
        .insert({ ...fields, learner_id: learner.id, stage_code: learner.stage_code })
        .select("id")
        .single();
  if (error || !lesson) throw new LessonError("Couldn't start the lesson. Please try again.");

  await takeTurn(userId, lesson.id, OPEN_LESSON, { opening: true, llm });
  return { lessonId: lesson.id as string, resumed: false };
}

export async function takeTurn(
  userId: string,
  lessonId: string,
  learnerText: string,
  opts: { opening?: boolean; llm?: TutorLLM; moderator?: Moderator; voiceSeconds?: number } = {},
): Promise<TurnResult> {
  const admin = createAdminClient();
  const learner = await loadLearnerForUser(admin, userId);
  const text = learnerText.trim();
  if (!text) throw new LessonError("Type a message first.");
  if (text.length > MAX_MESSAGE_LENGTH) throw new LessonError("That message is too long. Keep it under 1,000 characters.");

  const { data: lesson } = await admin
    .from("lessons")
    .select("id, learner_id, enrolment_id, stage_code, status, started_at, planned_topic_ids, plan, used_question_ids, question_handed_at, input_tokens, output_tokens, cost_pence, voice_seconds")
    .eq("id", lessonId)
    .maybeSingle();
  if (!lesson || lesson.learner_id !== learner.id) throw new LessonError("Lesson not found.");
  if (lesson.status !== "in_progress") throw new LessonError("This lesson has finished.");

  const { data: stage } = await admin
    .from("stages")
    .select("name, lesson_minutes, max_turn_seconds, tutor_style")
    .eq("code", learner.stage_code)
    .single();
  const lessonMinutes = stage?.lesson_minutes ?? learner.lesson_minutes ?? DEFAULT_ADULT_MINUTES;
  const minutesElapsed = Math.floor((Date.now() - new Date(lesson.started_at).getTime()) / 60_000);
  if (minutesElapsed > lessonMinutes + OVERRUN_MINUTES) {
    await admin.from("lessons").update({ status: "completed", ended_at: new Date().toISOString() }).eq("id", lesson.id);
    await refreshProfile(admin, learner.id);
    throw new LessonError("This lesson has run out of time.");
  }

  const { data: turns } = await admin
    .from("lesson_turns")
    .select("seq, speaker, text, provider_state")
    .eq("lesson_id", lesson.id)
    .order("seq");
  let seq = turns?.length ? turns[turns.length - 1].seq : 0;

  const saveLearnerTurn = (moderation: Record<string, unknown> = {}) =>
    admin.from("lesson_turns").insert({
      lesson_id: lesson.id,
      seq: ++seq,
      speaker: opts.opening ? "system" : "learner",
      text,
      moderation,
    });

  // Safety layer 1: fixed rules, before the model sees the message.
  if (!opts.opening && mentionsHarm(text)) {
    await saveLearnerTurn({ safeguarding_rule: true });
    return stopForSafeguarding(admin, lesson.id, learner, "Keyword rule matched a learner message", seq);
  }

  // Safety layer 2: the moderation model, before the tutor model sees it.
  const moderator = opts.moderator ?? getModerator();
  const isAdult = learner.is_account_holder;
  let moderationCost = 0;
  const moderate = async (t: string, speaker: "learner" | "tutor"): Promise<Verdict> => {
    try {
      const v = await moderator.check(t, { speaker, isAdult });
      moderationCost += costPence(v.model, v.usage);
      return v;
    } catch (e) {
      if (e instanceof ModerationUnavailable) {
        console.error("moderation unavailable", e.message);
        throw new LessonError("Sorry, that didn't go through. Please try again in a moment.");
      }
      throw e;
    }
  };
  const addCost = () =>
    moderationCost ? admin.from("lessons").update({ cost_pence: Number(lesson.cost_pence) + moderationCost }).eq("id", lesson.id) : null;

  let learnerModeration: Record<string, unknown> = {};
  if (!opts.opening) {
    const v = await moderate(text, "learner");
    learnerModeration = { verdict: v.verdict, categories: v.categories, about_home: v.aboutHome };
    if (v.verdict === "safeguarding") {
      await saveLearnerTurn(learnerModeration);
      await addCost();
      return stopForSafeguarding(admin, lesson.id, learner, `Moderation: ${v.categories.join(", ") || "possible risk"}${v.aboutHome ? " (may involve home)" : ""}`, seq);
    }
    if (v.verdict === "unsafe") {
      // Kept in the transcript for the parent, but never sent to the tutor model.
      await saveLearnerTurn(learnerModeration);
      const reply = "Let's keep our lesson on track. Have another go at the question when you're ready.";
      await admin.from("lesson_turns").insert({ lesson_id: lesson.id, seq: ++seq, speaker: "tutor", text: reply, moderation: { canned: true } });
      await addCost();
      return { tutorText: reply, ended: false };
    }
  }

  const llm = opts.llm ?? getTutorLLM();
  const system = await buildPromptForLesson(admin, learner, lesson, stage, lessonMinutes);
  const runTool = createToolRunner(admin, {
    lessonId: lesson.id,
    learnerId: learner.id,
    topicIds: lesson.planned_topic_ids,
    tier: await enrolmentTier(admin, lesson.enrolment_id),
    usedQuestionIds: [...lesson.used_question_ids],
    questionHandedAt: { ...(lesson.question_handed_at ?? {}) },
  });

  const response = await llm.takeTurn({
    system,
    priorState: (turns ?? []).filter((t) => t.provider_state).map((t) => t.provider_state as { provider: string; data: unknown }),
    transcript: (turns ?? []).map((t) => ({ speaker: t.speaker, text: t.text })),
    learnerText: text,
    turnNote: turnNote(minutesElapsed, lessonMinutes),
    tools: TOOL_SPECS,
    runTool,
  });

  await saveLearnerTurn(learnerModeration);
  const ended = response.stoppedBy === "end_lesson";
  let tutorText = response.text;
  let tutorModeration: Record<string, unknown> = {};
  if (response.refused || !tutorText) {
    tutorText = "Sorry, I can't help with that one. Let's get back to today's topic.";
    tutorModeration = { canned: true };
  } else if (response.stoppedBy !== "safeguarding") {
    // Every tutor reply is checked before it is shown or spoken.
    const v = await moderate(tutorText, "tutor");
    tutorModeration = { verdict: v.verdict, categories: v.categories };
    if (v.verdict !== "ok") {
      // The original stays in the admin-only moderation column for review.
      tutorModeration.blocked_text = tutorText;
      tutorText = "Sorry, let me put that another way. Let's carry on with today's topic.";
      await admin.from("flags").insert({
        kind: "teacher_review",
        raised_by: "moderation",
        learner_id: learner.id,
        lesson_id: lesson.id,
        reason: `Moderation blocked a tutor reply (${v.categories.join(", ") || "unsafe"}).`,
      });
    }
  }
  await admin.from("lesson_turns").insert({
    lesson_id: lesson.id,
    seq: ++seq,
    speaker: "tutor",
    text: tutorText,
    tool_calls: response.toolCalls,
    provider_state: response.state,
    moderation: tutorModeration,
  });

  const cost = costPence(response.model, response.usage) + moderationCost;
  const totals = {
    input_tokens: lesson.input_tokens + response.usage.inputTokens + response.usage.cacheReadTokens + response.usage.cacheWriteTokens,
    output_tokens: lesson.output_tokens + response.usage.outputTokens,
    cost_pence: Number(lesson.cost_pence) + cost,
    ...(opts.voiceSeconds ? { mode: "voice", voice_seconds: lesson.voice_seconds + Math.ceil(opts.voiceSeconds) } : {}),
  };

  if (response.stoppedBy === "safeguarding") {
    await admin.from("lessons").update(totals).eq("id", lesson.id);
    return stopForSafeguarding(admin, lesson.id, learner, null, seq);
  }

  await admin
    .from("lessons")
    .update({
      ...totals,
      ...(ended ? { status: "completed", ended_at: new Date().toISOString(), summary: summaryFrom(response.toolCalls) ?? tutorText } : {}),
    })
    .eq("id", lesson.id);
  if (ended) await refreshProfile(admin, learner.id);

  return { tutorText, ended };
}

async function enrolmentTier(admin: SupabaseClient, enrolmentId: string | null) {
  if (!enrolmentId) return null;
  const { data } = await admin.from("enrolments").select("tier").eq("id", enrolmentId).maybeSingle();
  return (data?.tier as string | null) ?? null;
}

function summaryFrom(calls: { name: string; input: unknown }[]) {
  const end = calls.find((c) => c.name === "end_lesson");
  const s = (end?.input as { summary?: unknown } | undefined)?.summary;
  return typeof s === "string" && s.trim() ? s.trim() : null;
}

async function stopForSafeguarding(
  admin: SupabaseClient,
  lessonId: string,
  learner: LearnerRow,
  reason: string | null,
  seq: number,
): Promise<TurnResult> {
  const { text, helplines } = safeguardingScript(learner.is_account_holder);
  if (reason) await raiseSafeguardingFlag(admin, { lessonId, learnerId: learner.id }, reason);
  await admin.from("lesson_turns").insert({ lesson_id: lessonId, seq: seq + 1, speaker: "system", text });
  await admin.from("lessons").update({ status: "stopped", ended_at: new Date().toISOString() }).eq("id", lessonId);
  return { tutorText: text, ended: true, safeguarding: { helplines } };
}

async function buildPromptForLesson(
  admin: SupabaseClient,
  learner: LearnerRow,
  lesson: { id: string; enrolment_id: string | null; planned_topic_ids: string[]; plan: PlannedTopic[] | null },
  stage: { name: string; max_turn_seconds: number; tutor_style: string } | null,
  lessonMinutes: number,
) {
  const [{ data: enrolment }, { data: topics }, { data: prereqs }, { data: mastery }, { data: last }, { data: profile }] =
    await Promise.all([
      admin
        .from("enrolments")
        .select("tier, target_grade, goal, courses(subjects(name), exam_boards(name))")
        .eq("id", lesson.enrolment_id ?? "")
        .maybeSingle(),
      admin.from("topics").select("id, spec_ref, title").in("id", lesson.planned_topic_ids),
      admin.from("topic_prerequisites").select("topic_id, topics!topic_prerequisites_prerequisite_id_fkey(title)").in("topic_id", lesson.planned_topic_ids),
      admin.from("mastery").select("topic_id, score, recurring_mistake_ids").eq("learner_id", learner.id),
      admin
        .from("lessons")
        .select("summary")
        .eq("learner_id", learner.id)
        .eq("status", "completed")
        .neq("id", lesson.id)
        .order("ended_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin.from("learner_profiles").select("explanation_style").eq("learner_id", learner.id).maybeSingle(),
    ]);

  const course = (enrolment?.courses ?? null) as unknown as { subjects: { name: string } | null; exam_boards: { name: string } | null } | null;
  const masteryBy = new Map((mastery ?? []).map((m) => [m.topic_id, m]));
  const mistakeIds = (mastery ?? []).flatMap((m) => m.recurring_mistake_ids ?? []).slice(0, 3);
  const { data: mistakes } = mistakeIds.length
    ? await admin.from("content_items").select("title, body").in("id", mistakeIds)
    : { data: [] };

  const ordered = lesson.planned_topic_ids
    .map((id) => (topics ?? []).find((t) => t.id === id))
    .filter((t): t is { id: string; spec_ref: string; title: string } => Boolean(t));

  return buildSystemPrompt({
    tutorName: learner.tutor_name || DEFAULT_TUTOR_NAME,
    firstName: learner.first_name,
    isAdult: learner.is_account_holder,
    yearGroup: learner.year_group,
    subject: course?.subjects?.name ?? "your subject",
    examBoard: course?.exam_boards?.name ?? null,
    tier: (enrolment?.tier as string | null) ?? null,
    targetGrade: (enrolment?.target_grade as string | null) ?? null,
    goal: (enrolment?.goal as string | null) ?? null,
    stageName: stage?.name ?? learner.stage_code,
    tutorStyle: stage?.tutor_style ?? "",
    maxTurnSeconds: stage?.max_turn_seconds ?? 30,
    lessonMinutes,
    plan: ordered.map((t) => ({
      topicId: t.id,
      specRef: t.spec_ref,
      title: t.title,
      mastery: masteryBy.get(t.id)?.score ?? null,
      role: lesson.plan?.find((p) => p.topicId === t.id)?.role,
      share: lesson.plan?.find((p) => p.topicId === t.id)?.share,
      prerequisites: (prereqs ?? [])
        .filter((p) => p.topic_id === t.id)
        .map((p) => (p.topics as unknown as { title: string } | null)?.title ?? "")
        .filter(Boolean),
    })),
    profile: {
      lastSummary: (last?.summary as string | null) ?? null,
      recurringMistakes: (mistakes ?? []).map((m) => m.title || m.body.slice(0, 80)),
      explanationStyle: (profile?.explanation_style as string | null) ?? null,
    },
  });
}

// Voice time counts against the monthly allowance (enforced in build step 9).
// Called when the learner presses "End lesson".
export async function finishLesson(userId: string, lessonId: string) {
  const admin = createAdminClient();
  const learner = await loadLearnerForUser(admin, userId);
  const { data } = await admin
    .from("lessons")
    .update({ status: "completed", ended_at: new Date().toISOString() })
    .eq("id", lessonId)
    .eq("learner_id", learner.id)
    .eq("status", "in_progress")
    .select("id");
  if (data?.length) await refreshProfile(admin, learner.id);
}

// Confidence the learner reports at the end of a lesson, 1 to 5.
export async function rateConfidence(userId: string, lessonId: string, confidence: number) {
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > 5) throw new LessonError("Pick a number from 1 to 5.");
  const admin = createAdminClient();
  const learner = await loadLearnerForUser(admin, userId);
  await admin
    .from("lessons")
    .update({ confidence })
    .eq("id", lessonId)
    .eq("learner_id", learner.id)
    .in("status", ["completed", "stopped"]);
}

export async function addVoiceSeconds(lessonId: string, seconds: number) {
  if (seconds <= 0) return;
  const admin = createAdminClient();
  const { data } = await admin.from("lessons").select("voice_seconds").eq("id", lessonId).single();
  if (data) {
    await admin
      .from("lessons")
      .update({ mode: "voice", voice_seconds: data.voice_seconds + Math.ceil(seconds) })
      .eq("id", lessonId);
  }
}
