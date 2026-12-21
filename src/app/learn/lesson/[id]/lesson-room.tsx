"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Notice } from "@/components/ui";
import { endLesson, reportMistake, sendMessage } from "../actions";

type Turn = { speaker: string; text: string };

// Text lesson room. The animated tutor and voice arrive in build step 4; this
// keeps the same layout: tutor at the top, working and input at the bottom.
export function LessonRoom({ lessonId, initialTurns, initialEnded }: { lessonId: string; initialTurns: Turn[]; initialEnded: boolean }) {
  const [turns, setTurns] = useState(initialTurns);
  const [ended, setEnded] = useState(initialEnded);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const [pending, startTransition] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [turns, pending]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || pending) return;
    setError(null);
    setDraft("");
    setTurns((t) => [...t, { speaker: "learner", text }]);
    startTransition(async () => {
      const res = await sendMessage(lessonId, text);
      if (!res.ok) {
        setError(res.error);
        setTurns((t) => t.slice(0, -1));
        setDraft(text);
        return;
      }
      setTurns((t) => [...t, { speaker: res.safeguarding ? "system" : "tutor", text: res.tutorText }]);
      if (res.ended) setEnded(true);
    });
  }

  function report() {
    const note = window.prompt?.("What looks wrong? (optional)") ?? "";
    startTransition(async () => {
      const res = await reportMistake(lessonId, note);
      setReported(res.ok);
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-4">
      <p className="mb-3 text-sm text-slate-600">Your tutor is an AI. Answers are checked against verified solutions, but it can still make mistakes.</p>
      <div className="flex-1 space-y-3" aria-live="polite">
        {turns.map((t, i) => (
          <div
            key={i}
            className={
              t.speaker === "learner"
                ? "ml-8 rounded-xl bg-indigo-700 px-4 py-3 text-base text-white"
                : t.speaker === "system"
                  ? "rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-base whitespace-pre-line text-slate-900"
                  : "mr-8 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base whitespace-pre-line text-slate-900"
            }
          >
            {t.text}
          </div>
        ))}
        {pending && <div className="mr-8 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-500">Thinking…</div>}
        <div ref={bottom} />
      </div>

      <div className="sticky bottom-0 mt-4 space-y-3 bg-slate-50 pb-2 pt-2">
        {error && <Notice>{error}</Notice>}
        {ended ? (
          <Notice tone="info">
            This lesson has finished.{" "}
            <Link href="/learn" className="font-semibold underline">
              Back to home
            </Link>
          </Notice>
        ) : (
          <form onSubmit={send} className="flex gap-2">
            <label htmlFor="msg" className="sr-only">
              Your answer or question
            </label>
            <textarea
              id="msg"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) send(e);
              }}
              maxLength={1000}
              rows={2}
              placeholder="Type your answer or question"
              className="min-h-12 flex-1 rounded-lg border border-slate-400 bg-white px-3 py-2 text-base focus:border-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
            <div className="w-24">
              <Button type="submit" disabled={pending || !draft.trim()}>
                Send
              </Button>
            </div>
          </form>
        )}
        {!ended && (
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={report} disabled={pending || reported}>
              {reported ? "Reported, thanks" : "Report a mistake"}
            </Button>
            <form action={endLesson.bind(null, lessonId)}>
              <Button type="submit" variant="secondary" disabled={pending}>
                End lesson
              </Button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
