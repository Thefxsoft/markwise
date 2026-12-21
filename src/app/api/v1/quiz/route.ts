import { ApiError, jsonBody, route } from "@/lib/api/session";
import { answerQuestion, currentQuestion, diagnosticResults, DiagnosticError, type QuizAnswer } from "@/lib/learning/diagnostic";

async function wrap<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DiagnosticError) throw new ApiError(400, e.message);
    throw e;
  }
}

// The current quiz question, or the results once it is done.
export const GET = route(["student", "adult"], async ({ user }) =>
  wrap(async () => {
    const q = await currentQuestion(user.id);
    if (q) return { done: false, question: q };
    return { done: true, results: await diagnosticResults(user.id) };
  }),
);

// { question_id, answer: { kind: "answer", text } | { kind: "dont_know" } | { kind: "not_covered" }, seconds? }
export const POST = route(["student", "adult"], async ({ user }, request) => {
  const body = await jsonBody(request);
  const answer = body.answer as QuizAnswer | undefined;
  const ok =
    answer &&
    (answer.kind === "dont_know" ||
      answer.kind === "not_covered" ||
      (answer.kind === "answer" && typeof answer.text === "string" && answer.text.trim()));
  if (typeof body.question_id !== "string" || !ok) throw new ApiError(400, "Type an answer, or pick one of the options.");
  const seconds = typeof body.seconds === "number" ? body.seconds : null;
  await wrap(() => answerQuestion(user.id, body.question_id as string, answer, seconds));
  return { ok: true };
});
