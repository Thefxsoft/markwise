import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { FALLBACK_LOOK, TutorAvatar } from "@/components/avatar";
import { Button, Card, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useSession } from "@/lib/session";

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
        <Button label={me.openLessonId ? "Carry on with your lesson" : "Start a lesson"} onPress={start} busy={busy} />
      )}
      {error ? <Notice>{error}</Notice> : null}
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
