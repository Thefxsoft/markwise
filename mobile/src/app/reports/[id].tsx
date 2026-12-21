import { useLocalSearchParams } from "expo-router";
import { Card, Loading, Notice, P, Screen } from "@/components/ui";
import type { WeeklyReport } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const List = ({ items }: { items: string[] }) => <>{items.map((t) => <P key={t}>• {t}</P>)}</>;

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<{ report: WeeklyReport }>(`/api/v1/reports/${id}`);
  if (error) return <Screen title="Weekly report"><Notice>{error}</Notice></Screen>;
  if (!data) return <Loading />;
  const r = data.report;
  return (
    <Screen title={`${r.firstName}'s week`}>
      <Card>
        <P bold>Lessons</P>
        <P>
          {r.attendance.attended} of {r.attendance.booked} booked lessons, {r.attendance.minutes} minutes in total
        </P>
      </Card>
      {r.topics.length ? (
        <Card>
          <P bold>Topics covered</P>
          {r.topics.map((t) => (
            <P key={t.title}>
              {t.title}: {t.before ?? "new"} → {t.after ?? "–"}
            </P>
          ))}
        </Card>
      ) : null}
      {r.strongest.length ? <Card><P bold>Strongest</P><List items={r.strongest} /></Card> : null}
      {r.weakest.length ? <Card><P bold>Needs most work</P><List items={r.weakest} /></Card> : null}
      {r.recurringMistakes.length ? <Card><P bold>Mistakes that keep coming back</P><List items={r.recurringMistakes} /></Card> : null}
      <Card>
        <P bold>Next week</P>
        <P>{r.nextWeek.lessonsBooked} lessons booked</P>
        <List items={r.nextWeek.topics} />
      </Card>
      <Card>
        <P bold>One thing that would help</P>
        <P>{r.tip}</P>
      </Card>
    </Screen>
  );
}
