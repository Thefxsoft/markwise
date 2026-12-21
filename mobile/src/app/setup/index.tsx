import { router } from "expo-router";
import { Button, P, Screen } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function Setup() {
  const { signOut } = useSession();
  return (
    <Screen title="Who is the tutor for?">
      <Button label="My child (under 18)" onPress={() => router.push("/setup/parent")} />
      <Button label="Me (18 or over)" variant="secondary" onPress={() => router.push("/setup/adult")} />
      <P muted>Parents hold the account for anyone under 18, pay, set the schedule and can read every lesson.</P>
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
