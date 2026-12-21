import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { Button, Card, Field, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { openPrivacy } from "@/lib/legal";
import { useSession } from "@/lib/session";

// Export my data and delete my data, for the account holder.
export default function PrivacyScreen() {
  const { me, signOut } = useSession();
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (me?.role !== "parent" && me?.role !== "adult") return null;

  const exportData = async () => {
    setBusy("export");
    setError(null);
    let file: File | null = null;
    try {
      const data = await api<object>("/api/v1/privacy/export");
      file = new File(Paths.cache, `markwise-data-${new Date().toISOString().slice(0, 10)}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "Your Markwise data" });
    } catch (e) {
      setError(errorText(e));
    } finally {
      // Don't leave a copy of the data in the app's cache.
      if (file?.exists) file.delete();
      setBusy(null);
    }
  };

  const deleteAll = async () => {
    setBusy("delete");
    setError(null);
    try {
      await api("/api/v1/account", { method: "DELETE", json: { confirm: confirm.trim().toUpperCase() } });
      await signOut();
    } catch (e) {
      setError(errorText(e));
      setBusy(null);
    }
  };

  return (
    <Screen title="Privacy">
      {error ? <Notice>{error}</Notice> : null}
      <Card>
        <P bold>Download your data</P>
        <P muted>
          One file with everything Markwise holds about your account{me.role === "parent" ? " and your children" : ""}: lessons, full transcripts, scores and
          reports. No audio is ever kept.
        </P>
        <Button label="Export my data" variant="secondary" busy={busy === "export"} onPress={() => void exportData()} />
      </Card>
      <Card>
        <P bold>Delete everything</P>
        <P muted>
          This deletes your account{me.role === "parent" ? ", every child's login" : ""} and all lessons, transcripts, scores and reports straight away. It can&apos;t be
          undone. Your subscription is with Apple or Google, so cancel it there too, in Plan and billing.
        </P>
        <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
        <Button
          label="Delete my account and data"
          variant="danger"
          disabled={confirm.trim().toUpperCase() !== "DELETE"}
          busy={busy === "delete"}
          onPress={() => void deleteAll()}
        />
      </Card>
      <P muted>Data is deleted automatically 12 months after a subscription ends.</P>
      <Button label="Read the privacy notice" variant="secondary" onPress={openPrivacy} />
    </Screen>
  );
}
