import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Button, Card, Notice, P, Screen } from "@/components/ui";
import { useSession } from "@/lib/session";

// Parent home: one card per child, opening that child's dashboard.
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
      {me.children.length > 0 && me.billing.enforced && !me.billing.hasAccess ? (
        <Notice tone="warn">Start your 14-day free trial so lessons can begin.</Notice>
      ) : null}
      {me.children.map((c) => (
        <Card key={c.id}>
          <P bold>{c.first_name}</P>
          <P muted>
            Year {c.year_group} · signs in as {c.username}
          </P>
          <Button label="Open dashboard" onPress={() => router.push({ pathname: "/parent/child/[id]", params: { id: c.id } })} />
        </Card>
      ))}
      {me.children.length ? <Button label="Weekly reports" variant="secondary" onPress={() => router.push("/reports")} /> : null}
      <Button label="Plan and billing" variant="secondary" onPress={() => router.push("/billing")} />
      <Button label="Text reminders" variant="secondary" onPress={() => router.push("/texts")} />
      <Button label="Privacy and your data" variant="secondary" onPress={() => router.push("/privacy")} />
      {me.children.length < 4 ? <Button label="Add a child" onPress={() => router.push("/parent/add-child")} /> : null}
      <P muted>Your child signs in on their own phone or tablet with their username and PIN. Choose &quot;I&apos;m a student&quot; on the first screen.</P>
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
