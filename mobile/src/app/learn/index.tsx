import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { FALLBACK_LOOK, TutorAvatar } from "@/components/avatar";
import { Button, Card, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useSession } from "@/lib/session";
import { countdown, whenLabel } from "@/lib/time";

// Learner home. The lesson schedule and countdown arrive with scheduling.
export default function LearnHome() {
  const { me, refresh, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  if (me?.role !== "student" && me?.role !== "adult") return null;
  const tutor = me.learner?.tutor;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const { lessonId } = await api<{ lessonId: string }>("/api/v1/lessons", { method: "POST" });
      router.push({ pathname: "/learn/lesson/[id]", params: { id: lessonId } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={`Hi ${me.learner?.firstName ?? "there"}`}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <TutorAvatar look={tutor?.look ?? FALLBACK_LOOK} size={88} label={`${tutor?.name ?? "Your tutor"}, your AI tutor`} />
          <View style={{ flex: 1, gap: 4 }}>
            <P bold>{tutor?.name ?? "Your tutor"}</P>
            <P muted>AI tutor for {me.enrolments.map((e) => e.course).filter(Boolean).join(", ") || "your course"}</P>
            <Button label="Change tutor" variant="secondary" onPress={() => router.push("/learn/tutor")} />
          </View>
        </View>
      </Card>
      {me.needsQuiz ? (
        <Card>
          <P bold>First, a short starting quiz</P>
          <P muted>About 15 minutes. It shows your tutor what you know, so lessons start in the right place.</P>
          <Button label="Start the quiz" onPress={() => router.push("/learn/quiz")} />
        </Card>
      ) : (
        <>
          {me.nextLesson ? (
            <Card>
              <P bold>Next lesson {countdown(me.nextLesson.startsAt)}</P>
              <P muted>{whenLabel(me.nextLesson.startsAt)}</P>
            </Card>
          ) : (
            <P muted>{me.canEditSchedule ? "Set your lesson days to get reminders." : "No lesson booked yet. Your parent sets your lesson times."}</P>
          )}
          {!me.lessonsOn ? (
            <Notice tone="warn">
              {me.role === "adult" ? "Start your 14-day free trial to begin lessons." : "Lessons are paused. Ask your parent to check the Markwise plan."}
            </Notice>
          ) : null}
          <Button label={me.openLessonId ? "Carry on with your lesson" : "Start a lesson"} onPress={start} busy={busy} />
          {me.voiceMinutesLeft !== null && me.lessonsOn ? (
            <P muted>
              {me.voiceMinutesLeft > 0
                ? `Voice time left this month: ${Math.floor(me.voiceMinutesLeft / 60)}h ${me.voiceMinutesLeft % 60}m`
                : "Voice time is used up this month, so lessons are by typing."}
            </P>
          ) : null}
          <Button label={me.canEditSchedule ? "My lesson schedule" : "My lessons"} variant="secondary" onPress={() => router.push("/learn/schedule")} />
          {me.learner ? (
            <Button label="My progress" variant="secondary" onPress={() => router.push({ pathname: "/learner/[id]/progress", params: { id: me.learner!.id } })} />
          ) : null}
          {me.role === "adult" && me.learner ? (
            <>
              <Button label="Past lessons" variant="secondary" onPress={() => router.push({ pathname: "/learner/[id]/lessons", params: { id: me.learner!.id } })} />
              <Button label="Weekly reports" variant="secondary" onPress={() => router.push("/reports")} />
              <Button label="Plan and billing" variant="secondary" onPress={() => router.push("/billing")} />
              <Button label="Privacy and your data" variant="secondary" onPress={() => router.push("/privacy")} />
            </>
          ) : null}
        </>
      )}
      {error ? <Notice>{error}</Notice> : null}
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
