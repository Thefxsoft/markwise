import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Button, Card, Notice, P, Screen } from "@/components/ui";
import { useSession } from "@/lib/session";

// Parent home. Schedules, reports and transcripts arrive in later build steps.
export default function ParentHome() {
  const { me, refresh, signOut } = useSession();
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  if (me?.role !== "parent") return null;

  return (
    <Screen title={`Hello${me.name ? ` ${me.name}` : ""}`}>
      {me.children.length === 0 ? <Notice tone="info">Add your child to get started.</Notice> : null}
      {me.children.map((c) => (
        <Card key={c.id}>
          <P bold>{c.first_name}</P>
          <P muted>
            Year {c.year_group} · signs in as {c.username}
          </P>
          <Button
            label="Lesson schedule"
            variant="secondary"
            onPress={() => router.push({ pathname: "/parent/schedule/[id]", params: { id: c.id } })}
          />
        </Card>
      ))}
      {me.children.length < 4 ? <Button label="Add a child" onPress={() => router.push("/parent/add-child")} /> : null}
      <P muted>Your child signs in on their own phone or tablet with their username and PIN. Choose &quot;I&apos;m a student&quot; on the first screen.</P>
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
