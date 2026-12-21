import { useLocalSearchParams } from "expo-router";
import { ScheduleEditor } from "@/components/schedule-editor";
import { Screen } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function ChildSchedule() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const child = me?.role === "parent" ? me.children.find((c) => c.id === id) : null;
  return (
    <Screen title={`${child?.first_name ?? "Lesson"} schedule`}>
      <ScheduleEditor learnerId={id} editable />
    </Screen>
  );
}
