import { Button, P, Screen } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function AdminOnWeb() {
  const { signOut } = useSession();
  return (
    <Screen title="Admin tools are on the website">
      <P>Content and review queues are managed on the Markwise website. Sign in there with this account.</P>
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
