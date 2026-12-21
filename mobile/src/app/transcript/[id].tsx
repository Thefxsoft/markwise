import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Card, colours, Loading, Notice, P, Screen } from "@/components/ui";
import type { Turn } from "@/lib/types";
import { useApi } from "@/lib/use-api";

type LessonDetail = { lesson: { summary: string | null; started_at: string | null }; turns: Turn[] };
const WHO: Record<string, string> = { learner: "Learner", tutor: "Tutor", system: "Markwise" };

// The full text transcript of one lesson. No audio is ever kept.
export default function Transcript() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<LessonDetail>(`/api/v1/lessons/${id}`);
  if (error) return <Screen title="Transcript"><Notice>{error}</Notice></Screen>;
  if (!data) return <Loading />;
  return (
    <Screen title="Transcript">
      {data.lesson.summary ? (
        <Card>
          <P bold>Summary</P>
          <P>{data.lesson.summary}</P>
        </Card>
      ) : null}
      {data.turns.map((t, i) => (
        <View key={t.seq ?? i} style={{ gap: 2, paddingLeft: t.speaker === "learner" ? 24 : 0 }}>
          <P muted bold>{WHO[t.speaker] ?? t.speaker}</P>
          <P style={t.speaker === "system" ? { color: colours.danger } : undefined}>{t.text}</P>
        </View>
      ))}
    </Screen>
  );
}
