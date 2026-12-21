"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { answerQuestion, DiagnosticError, type QuizAnswer } from "@/lib/learning/diagnostic";

export async function submitQuizAnswer(
  questionId: string,
  answer: QuizAnswer,
  seconds: number | null,
): Promise<{ error?: string }> {
  const { user } = await requireRole("student", "adult");
  try {
    await answerQuestion(user.id, questionId, answer, seconds);
  } catch (e) {
    if (!(e instanceof DiagnosticError)) console.error("quiz answer failed", e);
    return { error: e instanceof DiagnosticError ? e.message : "That didn't save. Please try again." };
  }
  revalidatePath("/learn/quiz");
  return {};
}
