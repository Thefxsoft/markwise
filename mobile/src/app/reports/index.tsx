import { router, useLocalSearchParams } from "expo-router";
import { Pressable } from "react-native";
import { Card, Loading, Notice, P, Screen } from "@/components/ui";
import type { ReportListItem } from "@/lib/types";
import { useApi } from "@/lib/use-api";

// Archive of the Sunday reports sent to this account.
export default function Reports() {
  const { learner } = useLocalSearchParams<{ learner?: string }>();
  const { data, error } = useApi<{ reports: ReportListItem[] }>(`/api/v1/reports${learner ? `?learner=${learner}` : ""}`);
  if (error) return <Screen title="Weekly reports"><Notice>{error}</Notice></Screen>;
  if (!data) return <Loading />;
  return (
    <Screen title="Weekly reports">
      {data.reports.length === 0 ? <P muted>The first report arrives on the Sunday after the first week of lessons.</P> : null}
      {data.reports.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/reports/[id]", params: { id: r.id } })}>
          <Card>
            <P bold>Week of {new Date(`${r.weekStart}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</P>
            <P muted>{r.firstName}</P>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
