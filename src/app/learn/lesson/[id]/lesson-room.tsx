"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { audioContext, makeAnalyser, playMp3, startRecording, type Recording } from "@/components/tutor/audio";
import { TutorAvatar, type Look } from "@/components/tutor/avatar";
import { Scratchpad } from "@/components/tutor/scratchpad";
import { useRouter } from "next/navigation";
import { Button, Notice } from "@/components/ui";
import { endLesson, reportMistake, sendMessage } from "../actions";
import { WrapUp } from "./wrap-up";

type Turn = { speaker: string; text: string };
type Phase = "idle" | "recording" | "thinking" | "speaking";

// The lesson room: the tutor takes the top half, the working area the bottom
// half. Captions are always on. Voice by default, typing as the fallback.
export function LessonRoom({
  lessonId,
  tutorName,
  look,
  initialTurns,
  initialEnded,
  summary,
  confidence,
  stopped,
}: {
  lessonId: string;
  tutorName: string;
  look: Look;
  initialTurns: Turn[];
  initialEnded: boolean;
  summary: string | null;
  confidence: number | null;
  stopped: boolean;
}) {
  const router = useRouter();
  const [turns, setTurns] = useState(initialTurns);
  const [ended, setEnded] = useState(initialEnded);
  const [phase, setPhase] = useState<Phase>("idle");
  const [voiceReady, setVoiceReady] = useState(false);
  const [voiceOff, setVoiceOff] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [nod, setNod] = useState(0);
  const [tab, setTab] = useState<"working" | "chat">("working");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const [, startTransition] = useTransition();
  const recording = useRef<Recording | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const caption = [...turns].reverse().find((t) => t.speaker !== "learner")?.text ?? "";
  const lastIsSafeguarding = turns.at(-1)?.speaker === "system";
  const busy = phase !== "idle";

  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [turns, tab]);
  useEffect(() => () => recording.current?.cancel(), []);
  // When the tutor ends the lesson, fetch its summary for the wrap-up.
  useEffect(() => {
    if (ended && !initialEnded) router.refresh();
  }, [ended, initialEnded, router]);

  async function speak(audio: string) {
    if (voiceOff) return;
    const a = analyser ?? makeAnalyser();
    setAnalyser(a);
    setPhase("speaking");
    try {
      await playMp3(audio, a);
    } finally {
      setPhase("idle");
    }
  }

  async function speakLatest() {
    const res = await fetch(`/api/v1/lessons/${lessonId}/speak`, { method: "POST" });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    await speak(body.audio);
  }

  // First tap: phones only allow sound after the learner touches the screen.
  async function startVoice() {
    audioContext();
    setVoiceReady(true);
    try {
      await speakLatest();
    } catch {
      setVoiceOff(true);
      setError("Voice isn't working right now, so let's type. Your tutor's words are shown above.");
    }
  }

  async function toggleMic() {
    setError(null);
    if (phase === "recording") {
      const r = recording.current;
      recording.current = null;
      if (!r) return;
      const blob = await r.stop();
      setPhase("thinking");
      setNod((n) => n + 1);
      try {
        const res = await fetch(`/api/v1/lessons/${lessonId}/voice`, { method: "POST", body: blob });
        const body = await res.json();
        if (!res.ok) {
          setError(body.error);
          setPhase("idle");
          return;
        }
        setTurns((t) => [...t, { speaker: "learner", text: body.learnerText }, { speaker: body.safeguarding ? "system" : "tutor", text: body.tutorText }]);
        if (body.ended) setEnded(true);
        await speak(body.audio);
      } catch {
        setError("Something went wrong. Try again, or type your answer.");
        setPhase("idle");
      }
      return;
    }
    if (busy) return;
    try {
      recording.current = await startRecording(() => void toggleMic());
      setPhase("recording");
    } catch {
      setError("I can't use the microphone. Check it's allowed for this site, or type your answer.");
    }
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setError(null);
    setDraft("");
    setTurns((t) => [...t, { speaker: "learner", text }]);
    setPhase("thinking");
    setNod((n) => n + 1);
    startTransition(async () => {
      const res = await sendMessage(lessonId, text);
      if (!res.ok) {
        setError(res.error);
        setTurns((t) => t.slice(0, -1));
        setDraft(text);
        setPhase("idle");
        return;
      }
      setTurns((t) => [...t, { speaker: res.safeguarding ? "system" : "tutor", text: res.tutorText }]);
      if (res.ended) setEnded(true);
      setPhase("idle");
      if (voiceReady && !voiceOff) speakLatest().catch(() => undefined);
    });
  }

  function report() {
    startTransition(async () => {
      const res = await reportMistake(lessonId, `Reported during the lesson. Tutor said: "${caption.slice(0, 400)}"`);
      setReported(res.ok);
    });
  }

  return (
    <main className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-md flex-col px-4 py-3">
      {/* Top half: the tutor and live captions */}
      <section className="flex basis-1/2 flex-col items-center overflow-hidden" aria-label="Tutor">
        <TutorAvatar look={look} analyser={analyser} nodKey={nod} size={150} label={`${tutorName}, your AI tutor`} />
        <p className="text-xs text-slate-600">{tutorName} is an AI tutor. Answers are checked against verified solutions.</p>
        <div
          className={`mt-2 w-full flex-1 overflow-y-auto rounded-xl px-4 py-3 text-lg leading-snug whitespace-pre-line ${
            lastIsSafeguarding ? "border-2 border-amber-400 bg-amber-50" : "border border-slate-300 bg-white"
          }`}
          aria-live="polite"
          aria-label="Captions"
        >
          {phase === "thinking" ? <span className="text-slate-500">Thinking…</span> : caption}
        </div>
      </section>

      {/* Bottom half: working area or chat history */}
      <section className="mt-3 flex basis-1/2 flex-col gap-2 overflow-hidden">
        <div className="grid grid-cols-2 gap-2" role="tablist">
          {(["working", "chat"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-10 rounded-lg text-base font-semibold ${tab === t ? "bg-slate-900 text-white" : "border border-slate-300 bg-white"}`}
            >
              {t === "working" ? "Working" : "Chat"}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          {tab === "working" ? (
            <Scratchpad />
          ) : (
            <div className="h-full space-y-2 overflow-y-auto">
              {turns.map((t, i) => (
                <p
                  key={i}
                  className={`rounded-lg px-3 py-2 text-base whitespace-pre-line ${t.speaker === "learner" ? "ml-8 bg-indigo-700 text-white" : "mr-8 border border-slate-300 bg-white"}`}
                >
                  {t.text}
                </p>
              ))}
              <div ref={bottom} />
            </div>
          )}
        </div>

        {error && <Notice>{error}</Notice>}
        {ended ? (
          <WrapUp lessonId={lessonId} summary={summary} initialConfidence={confidence} stopped={stopped} />
        ) : !voiceReady && !voiceOff ? (
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" onClick={startVoice}>
              Start with voice
            </Button>
            <Button type="button" variant="secondary" onClick={() => setVoiceOff(true)}>
              Type instead
            </Button>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              {!voiceOff && (
                <button
                  type="button"
                  onClick={toggleMic}
                  disabled={phase === "thinking" || phase === "speaking"}
                  aria-label={phase === "recording" ? "Stop and send" : "Speak"}
                  className={`min-h-14 min-w-14 rounded-full text-base font-bold text-white disabled:opacity-50 ${phase === "recording" ? "animate-pulse bg-red-700" : "bg-indigo-700"}`}
                >
                  {phase === "recording" ? "Send" : "Talk"}
                </button>
              )}
              <form onSubmit={send} className="flex flex-1 gap-2">
                <label htmlFor="msg" className="sr-only">
                  Type your answer
                </label>
                <input
                  id="msg"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={1000}
                  autoComplete="off"
                  placeholder="Or type here"
                  className="min-h-14 flex-1 rounded-lg border border-slate-400 bg-white px-3 text-base focus:border-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
                <div className="w-20">
                  <Button type="submit" disabled={busy || !draft.trim()}>
                    Send
                  </Button>
                </div>
              </form>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary" onClick={report} disabled={reported}>
                {reported ? "Reported, thanks" : "Report a mistake"}
              </Button>
              <form action={endLesson.bind(null, lessonId)}>
                <Button type="submit" variant="secondary" disabled={busy}>
                  End lesson
                </Button>
              </form>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
