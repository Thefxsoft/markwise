"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Card, Notice } from "@/components/ui";
import type { QuizAnswer } from "@/lib/learning/diagnostic";
import { submitQuizAnswer } from "./actions";

export function QuizQuestion({ questionId, topic, body }: { questionId: string; topic: string; body: string }) {
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  const send = (a: QuizAnswer) =>
    startTransition(async () => {
      const seconds = shownAt.current ? (performance.now() - shownAt.current) / 1000 : null;
      const res = await submitQuizAnswer(questionId, a, seconds);
      if (res.error) setError(res.error);
    });

  return (
    <Card>
      <p className="text-sm font-semibold text-slate-600">{topic}</p>
      <p className="mt-2 whitespace-pre-wrap text-lg">{body}</p>
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (answer.trim()) send({ kind: "answer", text: answer });
        }}
      >
        <label htmlFor="answer" className="text-base font-semibold">
          Your answer
        </label>
        <input
          id="answer"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          maxLength={200}
          autoComplete="off"
          className="min-h-12 rounded-lg border border-slate-400 px-3 text-base focus:border-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        />
        {error && <Notice>{error}</Notice>}
        <Button type="submit" disabled={pending || !answer.trim()}>
          {pending ? "Saving…" : "Next"}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => send({ kind: "dont_know" })}>
            I don&apos;t know
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => send({ kind: "not_covered" })}>
            Not done at school yet
          </Button>
        </div>
      </form>
    </Card>
  );
}
