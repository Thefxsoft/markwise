import { ScheduleEditor } from "@/components/schedule-editor";
import { Screen } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function MySchedule() {
  const { me } = useSession();
  if (me?.role !== "student" && me?.role !== "adult") return null;
  return (
    <Screen title="My lessons">
      {me.learner ? <ScheduleEditor learnerId={me.learner.id} editable={me.canEditSchedule} /> : null}
    </Screen>
  );
}
