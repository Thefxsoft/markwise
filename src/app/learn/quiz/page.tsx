import Link from "next/link";
import { Card, Notice, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { currentQuestion, diagnosticResults, DiagnosticError } from "@/lib/learning/diagnostic";
import { QuizQuestion } from "./quiz-question";

export const metadata = { title: "Starting quiz · Markwise" };

// The diagnostic quiz: one question at a time, no hints, no marks shown.
export default async function QuizPage() {
  const { user } = await requireRole("student", "adult");
  let q;
  try {
    q = await currentQuestion(user.id);
  } catch (e) {
    if (!(e instanceof DiagnosticError)) throw e;
    return (
      <Page title="Starting quiz">
        <Notice>{e.message}</Notice>
        <Link href="/learn" className="font-semibold underline">Back to home</Link>
      </Page>
    );
  }

  if (!q) {
    const results = await diagnosticResults(user.id);
    const toWork = results.filter((r) => !r.notCovered && r.score < 50).slice(0, 3);
    return (
      <Page title="Quiz done, well done">
        <Card>
          <p className="text-base">Your tutor now knows where to start.</p>
          {toWork.length > 0 && (
            <p className="mt-2 text-base">
              First up: {toWork.map((r) => r.title).join(", ")}.
            </p>
          )}
          <p className="mt-2 text-sm text-slate-600">
            Topics you haven&apos;t done at school yet are saved as &quot;not covered yet&quot; and left out of lessons for now.
          </p>
        </Card>
        <Link
          href="/learn"
          className="inline-flex min-h-12 items-center justify-center rounded-lg bg-indigo-700 px-5 font-semibold text-white"
        >
          Back to home
        </Link>
      </Page>
    );
  }

  return (
    <Page title="Starting quiz">
      <p className="text-sm text-slate-600">
        Question {q.index + 1} of {q.total}. No hints and no marks: just show what you know. About 15 minutes.
      </p>
      <QuizQuestion key={q.questionId} questionId={q.questionId} topic={q.topicTitle} body={q.body} />
    </Page>
  );
}
