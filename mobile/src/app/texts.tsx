import { useEffect, useState } from "react";
import { Button, Field, Notice, P, Screen, Tick } from "@/components/ui";
import { api, errorText } from "@/lib/api";

type Texts = { phone: string | null; enabled: boolean };

// Optional text-message reminders to the account holder's own mobile:
// 10 minutes before each lesson, and if a child hasn't joined.
export default function TextsScreen() {
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Texts>("/api/v1/account/texts").then(
      (d) => {
        setPhone(d.phone ?? "");
        setEnabled(d.enabled);
      },
      (e) => setError(errorText(e)),
    );
  }, []);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<Texts>("/api/v1/account/texts", { method: "PUT", json: { enabled, phone } });
      setPhone(r.phone ?? "");
      setMsg({ tone: "info", text: r.enabled ? "Text reminders are on." : "Text reminders are off." });
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Text reminders">
      {error ? <Notice>{error}</Notice> : null}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <P>Get a text 10 minutes before each lesson, and if your child hasn&apos;t joined 5 minutes after it starts. Push notifications are sent either way.</P>
      <Field label="Your UK mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Tick label="Send me text reminders" value={enabled} onChange={setEnabled} />
      <Button label="Save" onPress={() => void save()} busy={busy} />
      <P muted>We only use this number for lesson reminders. Turn texts off or clear the number any time.</P>
    </Screen>
  );
}
