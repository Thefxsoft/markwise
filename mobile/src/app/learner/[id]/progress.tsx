import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ScoreBar } from "@/components/score-bar";
import { Card, Loading, Notice, P, Screen, Tick } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import type { Progress } from "@/lib/types";
import { useApi } from "@/lib/use-api";

// Progress across the whole specification, topic by topic. Topics not taught
// at school yet can be marked so lessons skip them.
export default function ProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useApi<Progress>(`/api/v1/learners/${id}/progress`);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (error) return <Screen title="Progress"><Notice>{error}</Notice></Screen>;
  if (!data) return <Loading />;

  const toggle = (topicId: string, value: boolean) =>
    api(`/api/v1/learners/${id}/topics/${topicId}`, { method: "PUT", json: { notCoveredYet: value } }).then(
      () => reload(),
      (e) => setSaveError(errorText(e)),
    );

  return (
    <Screen title="Progress">
      <Card>
        <P bold>{data.course ?? "Course"}{data.tier ? ` · ${data.tier}` : ""}</P>
        {data.targetGrade ? <P muted>Target grade {data.targetGrade}</P> : null}
        <P>{data.overall === null ? "No scores yet. They appear after the starting quiz." : `Average across topics: ${data.overall} out of 100`}</P>
        <ScoreBar score={data.overall} />
      </Card>
      {saveError ? <Notice>{saveError}</Notice> : null}
      <P muted>Scores are checked against verified solutions. They fade slowly when a topic hasn&apos;t been practised for a few weeks, so it comes back for review.</P>
      {data.topics.map((t) => (
        <Card key={t.topicId}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <P bold style={{ flex: 1 }}>{t.title}</P>
            <P muted>{t.notCoveredYet ? "Skipped" : t.score === null ? "Not started" : `${t.score}`}</P>
          </View>
          {t.notCoveredYet ? null : <ScoreBar score={t.score} />}
          <Tick label="Not covered at school yet" value={t.notCoveredYet} onChange={(v) => void toggle(t.topicId, v)} />
        </Card>
      ))}
    </Screen>
  );
}
