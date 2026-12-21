import { router } from "expo-router";
import { useState } from "react";
import { Button, Field, Notice, P, Screen, Tick } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { openChildPrivacy, openPrivacy, openTerms } from "@/lib/legal";
import { useSession } from "@/lib/session";

export default function ParentSetup() {
  const { refresh } = useSession();
  const [name, setName] = useState("");
  const [guardian, setGuardian] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/account", { json: { kind: "parent", first_name: name.trim(), guardian, terms } });
      await refresh();
      router.replace("/parent/add-child");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Your parent account">
      <Field label="Your first name" value={name} onChangeText={setName} autoComplete="given-name" textContentType="givenName" />
      <Tick label="I am the parent or legal guardian of the child I'm adding, and I'm 18 or over." value={guardian} onChange={setGuardian} />
      <Tick label="I accept the terms and the privacy notice." value={terms} onChange={setTerms} />
      <Button label="Read the terms" variant="secondary" onPress={openTerms} />
      <Button label="Read the privacy notice" variant="secondary" onPress={openPrivacy} />
      <Button label="Privacy notice for your child" variant="secondary" onPress={openChildPrivacy} />
      <P muted>We only ask for your child&apos;s first name, year group and learning progress. No surname, school, photo or date of birth.</P>
      {error ? <Notice>{error}</Notice> : null}
      <Button label="Continue" onPress={submit} busy={busy} disabled={!name.trim() || !guardian || !terms} />
    </Screen>
  );
}
