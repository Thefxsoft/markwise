import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { ScoreBar } from "@/components/score-bar";
import { Button, Card, Field, Loading, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { LessonSummary, Progress } from "@/lib/types";
import { useApi } from "@/lib/use-api";

// One child's dashboard: headline progress, recent attendance, and links to
// the full progress, transcripts, reports and settings.
export default function ChildDashboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, refresh } = useSession();
  const progress = useApi<Progress>(`/api/v1/learners/${id}/progress`);
  const lessons = useApi<{ lessons: LessonSummary[] }>(`/api/v1/learners/${id}/lessons`);
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [now] = useState(() => Date.now());
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const child = me?.role === "parent" ? me.children.find((c) => c.id === id) : undefined;
  if (!child) return null;
  if (!progress.data && !progress.error) return <Loading />;

  const recent = (lessons.data?.lessons ?? []).filter((l) => {
    const t = new Date(l.startedAt ?? l.scheduledFor ?? 0);
    return now - +t < 7 * 864e5;
  });
  const attended = recent.filter((l) => l.status === "completed").length;

  const savePin = () =>
    api(`/api/v1/learners/${id}/pin`, { method: "PUT", json: { pin, pinConfirm } }).then(
      () => {
        setPin("");
        setPinConfirm("");
        setMsg({ tone: "info", text: `${child.first_name}'s new PIN is saved.` });
      },
      (e) => setMsg({ tone: "error", text: errorText(e) }),
    );

  const reset = () =>
    Alert.alert(
      "Reset learning profile?",
      `This clears ${child.first_name}'s topic scores. They'll take the starting quiz again. Lessons and transcripts are kept.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () =>
            void api(`/api/v1/learners/${id}/reset`, { method: "POST" }).then(
              () => {
                setMsg({ tone: "info", text: "Profile reset." });
                return progress.reload();
              },
              (e) => setMsg({ tone: "error", text: errorText(e) }),
            ),
        },
      ],
    );

  const remove = () =>
    Alert.alert(
      `Delete ${child.first_name}'s data?`,
      `This deletes ${child.first_name}'s login, lessons, transcripts, scores and reports straight away. It can't be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            void api(`/api/v1/learners/${id}`, { method: "DELETE", json: { confirm: "DELETE" } }).then(
              async () => {
                await refresh();
                router.replace("/parent");
              },
              (e) => setMsg({ tone: "error", text: errorText(e) }),
            ),
        },
      ],
    );

  return (
    <Screen title={child.first_name}>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Card>
        <P bold>This week</P>
        <P>
          {attended} lesson{attended === 1 ? "" : "s"} completed{recent.some((l) => l.status === "missed") ? `, ${recent.filter((l) => l.status === "missed").length} missed` : ""}
        </P>
        {progress.data ? (
          <>
            <P muted>{progress.data.overall === null ? "No scores yet" : `Average topic score ${progress.data.overall} out of 100`}</P>
            <ScoreBar score={progress.data.overall} />
          </>
        ) : null}
      </Card>
      <Button label="Progress by topic" onPress={() => router.push({ pathname: "/learner/[id]/progress", params: { id } })} />
      <Button label="Lessons and transcripts" variant="secondary" onPress={() => router.push({ pathname: "/learner/[id]/lessons", params: { id } })} />
      <Button label="Weekly reports" variant="secondary" onPress={() => router.push({ pathname: "/reports", params: { learner: id } })} />
      <Button label="Lesson schedule" variant="secondary" onPress={() => router.push({ pathname: "/parent/schedule/[id]", params: { id } })} />

      <Card>
        <P bold>Login PIN</P>
        <P muted>{child.first_name} signs in as {child.username}.</P>
        <Field label="New 6-digit PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={6} secureTextEntry />
        <Field label="Type it again" value={pinConfirm} onChangeText={setPinConfirm} keyboardType="number-pad" maxLength={6} secureTextEntry />
        <Button label="Save PIN" variant="secondary" disabled={pin.length !== 6} onPress={() => void savePin()} />
      </Card>
      <Button label="Reset learning profile" variant="danger" onPress={reset} />
      <Button label={`Delete ${child.first_name}'s data`} variant="danger" onPress={remove} />
    </Screen>
  );
}
