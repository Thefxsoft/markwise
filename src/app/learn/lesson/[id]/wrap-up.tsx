"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Card } from "@/components/ui";
import { saveConfidence } from "../actions";

// Lesson summary: the tutor's 3-sentence wrap-up and a 1 to 5 confidence check.
export function WrapUp({
  lessonId,
  summary,
  initialConfidence,
  stopped,
}: {
  lessonId: string;
  summary: string | null;
  initialConfidence: number | null;
  stopped: boolean;
}) {
  const [confidence, setConfidence] = useState(initialConfidence);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const pick = (n: number) =>
    startTransition(async () => {
      const res = await saveConfidence(lessonId, n);
      setFailed(!res.ok);
      if (res.ok) setConfidence(n);
    });

  return (
    <Card>
      <h2 className="text-lg font-semibold">{stopped ? "This lesson has stopped" : "Lesson finished"}</h2>
      {summary && !stopped && <p className="mt-2 text-base">{summary}</p>}
      {!stopped && (
        <fieldset className="mt-4" disabled={pending}>
          <legend className="text-base font-semibold">How confident do you feel about today&apos;s topics?</legend>
          <div className="mt-2 flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => pick(n)}
                aria-pressed={confidence === n}
                className={`min-h-12 min-w-12 rounded-lg border text-lg font-bold ${confidence === n ? "border-indigo-700 bg-indigo-700 text-white" : "border-slate-400 bg-white"}`}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="mt-1 text-sm text-slate-600">1 is not at all, 5 is very confident.</p>
          {confidence && <p className="mt-1 text-sm font-semibold text-green-800">Thanks, saved.</p>}
          {failed && <p className="mt-1 text-sm text-red-800">That didn&apos;t save. Please try again.</p>}
        </fieldset>
      )}
      <Link href="/learn" className="mt-4 inline-block font-semibold text-indigo-800 underline">
        Back to home
      </Link>
    </Card>
  );
}
