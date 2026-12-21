import { router, useLocalSearchParams } from "expo-router";
import { Pressable } from "react-native";
import { Card, Loading, Notice, P, Screen } from "@/components/ui";
import type { LessonSummary } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const STATUS: Record<string, string> = { completed: "Completed", missed: "Missed", in_progress: "In progress" };

// Attendance history. Tap a lesson to read its full transcript.
export default function LessonHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<{ lessons: LessonSummary[] }>(`/api/v1/learners/${id}/lessons`);
  if (error) return <Screen title="Lessons"><Notice>{error}</Notice></Screen>;
  if (!data) return <Loading />;
  return (
    <Screen title="Lessons">
      {data.lessons.length === 0 ? <P muted>No lessons yet.</P> : null}
      {data.lessons.map((l) => {
        const when = new Date(l.startedAt ?? l.scheduledFor ?? 0);
        return (
          <Pressable
            key={l.id}
            accessibilityRole="button"
            disabled={l.status === "missed"}
            onPress={() => router.push({ pathname: "/transcript/[id]", params: { id: l.id } })}
          >
            <Card>
              <P bold>
                {when.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" })} ·{" "}
                {STATUS[l.status] ?? l.status}
              </P>
              {l.status !== "missed" ? <P muted>{l.minutes} min · {l.mode === "voice" ? "Voice" : "Text"}</P> : null}
              {l.summary ? <P>{l.summary}</P> : null}
              {l.status !== "missed" ? <P muted>Read transcript ›</P> : null}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
