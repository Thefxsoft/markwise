import { Redirect } from "expo-router";
import { Button, Loading, Notice, Screen } from "@/components/ui";
import { homeFor, useSession } from "@/lib/session";

// Sends each person to the right place on launch.
export default function Index() {
  const { ready, session, me, meError, refresh, signOut } = useSession();
  if (!ready) return <Loading />;
  if (session && meError && !me) {
    return (
      <Screen title="Markwise">
        <Notice>{meError}</Notice>
        <Button label="Try again" onPress={refresh} />
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Screen>
    );
  }
  return <Redirect href={homeFor(me, Boolean(session))} />;
}
