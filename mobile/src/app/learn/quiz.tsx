import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, Field, Loading, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useSession } from "@/lib/session";

type Quiz =
  | { done: false; question: { questionId: string; index: number; total: number; topicTitle: string; body: string } }
  | { done: true; results: { title: string; score: number; notCovered: boolean }[] };

// The starting quiz: one question at a time, no hints and no marks shown.
export default function QuizScreen() {
  const { refresh } = useSession();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);

  const load = useCallback(
    () =>
      api<Quiz>("/api/v1/quiz").then(
        async (q) => {
          setQuiz(q);
          setAnswer("");
          shownAt.current = Date.now();
          if (q.done) await refresh();
        },
        (e) => setError(errorText(e)),
      ),
    [refresh],
  );

  useEffect(() => {
    load();
  }, [load]);

  if (!quiz && !error) return <Loading />;

  const send = async (a: { kind: "answer"; text: string } | { kind: "dont_know" } | { kind: "not_covered" }) => {
    if (!quiz || quiz.done) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/quiz", {
        json: { question_id: quiz.question.questionId, answer: a, seconds: (Date.now() - shownAt.current) / 1000 },
      });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (quiz?.done) {
    const first = quiz.results.filter((r) => !r.notCovered && r.score < 50).slice(0, 3);
    return (
      <Screen title="Quiz done, well done">
        <Card>
          <P>Your tutor now knows where to start.</P>
          {first.length ? <P>First up: {first.map((r) => r.title).join(", ")}.</P> : null}
          <P muted>Topics you haven&apos;t done at school yet are left out of lessons for now.</P>
        </Card>
        <Button label="Back to home" onPress={() => router.replace("/learn")} />
      </Screen>
    );
  }

  const q = quiz?.question;
  return (
    <Screen title="Starting quiz">
      {q ? (
        <>
          <P muted>
            Question {q.index + 1} of {q.total}. No hints and no marks: just show what you know.
          </P>
          <Card>
            <P muted>{q.topicTitle}</P>
            <P style={{ fontSize: 20, lineHeight: 28 }}>{q.body}</P>
          </Card>
          <Field label="Your answer" value={answer} onChangeText={setAnswer} maxLength={200} autoCorrect={false} returnKeyType="next" onSubmitEditing={() => answer.trim() && send({ kind: "answer", text: answer })} />
          <Button label="Next" onPress={() => send({ kind: "answer", text: answer })} busy={busy} disabled={!answer.trim()} />
          <Button label="I don't know" variant="secondary" onPress={() => send({ kind: "dont_know" })} disabled={busy} />
          <Button label="Not done at school yet" variant="secondary" onPress={() => send({ kind: "not_covered" })} disabled={busy} />
        </>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
    </Screen>
  );
}
