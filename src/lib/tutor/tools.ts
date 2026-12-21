import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculate, checkAnswer } from "./maths";
import { nextScore, type Outcome } from "./mastery";
import type { ToolOutcome, ToolSpec } from "./llm/types";

// The eight tools from the brief. Each one is limited to this lesson: its
// planned topics and the questions it has handed out. Runs on the server with
// the service role, after the lesson's owner has been checked.

export type LessonContext = {
  lessonId: string;
  learnerId: string;
  topicIds: string[];
  tier: string | null;
  usedQuestionIds: string[];
};

const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const TOOL_SPECS: ToolSpec[] = [
  {
    name: "get_topic_content",
    description:
      "Get the verified teaching content for a topic in today's plan: an explanation at the requested level, worked examples and common mistakes with corrections. Call before explaining anything.",
    parameters: obj({
      topic_id: { type: "string", description: "A topic_id from today's lesson plan." },
      level: { type: "string", enum: ["first_time", "revision"], description: "first_time for a new topic, revision for one already met." },
    }),
  },
  {
    name: "get_question",
    description:
      "Get a verified practice question for a topic in today's plan. Returns the question, its marks, two hints, the worked solution steps and the final answer. Never reveal the answer or solution before the learner has tried.",
    parameters: obj({
      topic_id: { type: "string" },
      difficulty: { type: "string", enum: ["easy", "medium", "exam"] },
    }),
  },
  {
    name: "check_answer",
    description:
      'Check the learner\'s answer to a question from get_question against the verified answer. Returns "correct", "incorrect" or "unsure".',
    parameters: obj({
      question_id: { type: "string" },
      learner_answer: { type: "string", description: "The learner's final answer, exactly as they gave it." },
    }),
  },
  {
    name: "calculate",
    description: "Evaluate one arithmetic expression exactly, e.g. 3/4 + 1/8 or 2^5. Use for every calculation.",
    parameters: obj({ expression: { type: "string" } }),
  },
  {
    name: "update_mastery",
    description: "Record how the learner did on one question, after it is finished.",
    parameters: obj({
      topic_id: { type: "string" },
      outcome: { type: "string", enum: ["correct_no_hints", "correct_with_hints", "incorrect"] },
      hints_used: { type: "integer", minimum: 0, maximum: 3 },
    }),
  },
  {
    name: "flag_for_teacher_review",
    description: "Ask a human teacher to check something you are unsure about. Say \"I want to double-check that\" to the learner too.",
    parameters: obj({
      reason: { type: "string", description: "What you are unsure about, in one or two sentences. No personal details." },
      question_id: { type: "string", description: 'The question involved, or "" if none.' },
    }),
  },
  {
    name: "raise_safeguarding_flag",
    description:
      "Call immediately if the learner mentions self-harm, being hurt, abuse or danger. Stops the lesson, shows the approved safeguarding message and alerts a trained person.",
    parameters: obj({ reason: { type: "string", description: "Briefly, what the learner said that raised concern." } }),
  },
  {
    name: "end_lesson",
    description: "End the lesson after giving your 3-sentence summary.",
    parameters: obj({ summary: { type: "string", description: "The 3-sentence summary you gave." } }),
  },
];

function str(input: unknown, key: string): string {
  const v = (input as Record<string, unknown> | null)?.[key];
  return typeof v === "string" ? v : "";
}

export function createToolRunner(admin: SupabaseClient, ctx: LessonContext) {
  const inPlan = (topicId: string) => ctx.topicIds.includes(topicId);
  const notInPlan = { content: { error: "That topic is not in today's lesson plan." }, isError: true };

  return async function runTool(name: string, input: unknown): Promise<ToolOutcome> {
    switch (name) {
      case "get_topic_content": {
        const topicId = str(input, "topic_id");
        if (!inPlan(topicId)) return notInPlan;
        const level = str(input, "level") === "revision" ? "explanation_revision" : "explanation_first";
        const { data } = await admin
          .from("content_items")
          .select("kind, title, body, correction")
          .eq("topic_id", topicId)
          .eq("status", "live")
          .in("kind", [level, "worked_example", "common_mistake"])
          .order("sort_order");
        if (!data?.length) return { content: { error: "No verified content for this topic yet. Flag it for teacher review." }, isError: true };
        return {
          content: {
            explanation: data.filter((d) => d.kind === level).map((d) => d.body),
            worked_examples: data.filter((d) => d.kind === "worked_example").map((d) => ({ title: d.title, steps: d.body })),
            common_mistakes: data.filter((d) => d.kind === "common_mistake").map((d) => ({ mistake: d.body, correction: d.correction })),
          },
        };
      }

      case "get_question": {
        const topicId = str(input, "topic_id");
        if (!inPlan(topicId)) return notInPlan;
        const difficulty = str(input, "difficulty");
        let query = admin
          .from("questions")
          .select("id, body, answer, solution, hints, marks, mark_scheme")
          .eq("topic_id", topicId)
          .eq("status", "live")
          .eq("difficulty", difficulty);
        if (ctx.tier) query = query.or(`tier.is.null,tier.eq.${ctx.tier}`);
        const { data } = await query;
        const unused = (data ?? []).filter((q) => !ctx.usedQuestionIds.includes(q.id));
        if (!unused.length) {
          return {
            content: { error: `No unused ${difficulty} questions left for this topic. Try another difficulty or move on.` },
            isError: true,
          };
        }
        const q = unused[Math.floor(Math.random() * unused.length)];
        ctx.usedQuestionIds.push(q.id);
        await admin.from("lessons").update({ used_question_ids: ctx.usedQuestionIds }).eq("id", ctx.lessonId);
        return {
          content: {
            question_id: q.id,
            question: q.body,
            marks: q.marks,
            hints: q.hints,
            worked_solution: q.solution,
            final_answer: q.answer,
            mark_scheme: q.mark_scheme,
          },
        };
      }

      case "check_answer": {
        const questionId = str(input, "question_id");
        if (!ctx.usedQuestionIds.includes(questionId)) {
          return { content: { error: "Only questions from get_question in this lesson can be checked." }, isError: true };
        }
        const { data: q } = await admin.from("questions").select("answer").eq("id", questionId).single();
        if (!q) return { content: { error: "Question not found." }, isError: true };
        return { content: { result: checkAnswer(str(input, "learner_answer"), q.answer), verified_answer: q.answer } };
      }

      case "calculate": {
        const r = calculate(str(input, "expression"));
        return "error" in r ? { content: r, isError: true } : { content: r };
      }

      case "update_mastery": {
        const topicId = str(input, "topic_id");
        if (!inPlan(topicId)) return notInPlan;
        const outcome = str(input, "outcome") as Outcome;
        if (!["correct_no_hints", "correct_with_hints", "incorrect"].includes(outcome)) {
          return { content: { error: "Unknown outcome." }, isError: true };
        }
        const { data: current } = await admin
          .from("mastery")
          .select("score")
          .eq("learner_id", ctx.learnerId)
          .eq("topic_id", topicId)
          .maybeSingle();
        const score = nextScore(current?.score ?? 0, outcome);
        const { error } = await admin.from("mastery").upsert({
          learner_id: ctx.learnerId,
          topic_id: topicId,
          score,
          not_covered_yet: false,
          last_practised_at: new Date().toISOString(),
        });
        if (error) return { content: { error: "Could not save progress." }, isError: true };
        return { content: { topic_id: topicId, mastery: score } };
      }

      case "flag_for_teacher_review": {
        const questionId = str(input, "question_id");
        await admin.from("flags").insert({
          kind: "teacher_review",
          raised_by: "tutor",
          learner_id: ctx.learnerId,
          lesson_id: ctx.lessonId,
          question_id: questionId && ctx.usedQuestionIds.includes(questionId) ? questionId : null,
          reason: str(input, "reason").slice(0, 1000),
        });
        return { content: { flagged: true } };
      }

      case "raise_safeguarding_flag": {
        await raiseSafeguardingFlag(admin, ctx, `Tutor: ${str(input, "reason")}`);
        return { content: { stopped: true }, stop: "safeguarding" };
      }

      case "end_lesson": {
        return { content: { ended: true, summary: str(input, "summary") }, stop: "end_lesson" };
      }

      default:
        return { content: { error: `Unknown tool ${name}` }, isError: true };
    }
  };
}

// A trained person reviews every safeguarding flag. The parent is not emailed
// automatically, because the concern may be about home: the reviewer decides.
export async function raiseSafeguardingFlag(
  admin: SupabaseClient,
  ctx: Pick<LessonContext, "lessonId" | "learnerId">,
  reason: string,
) {
  await admin.from("flags").insert({
    kind: "safeguarding",
    raised_by: reason.startsWith("Tutor:") ? "tutor" : "moderation",
    learner_id: ctx.learnerId,
    lesson_id: ctx.lessonId,
    reason: reason.slice(0, 1000),
    notify_parent: false,
  });
}
