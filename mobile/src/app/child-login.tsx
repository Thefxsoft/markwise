import { router } from "expo-router";
import { useState } from "react";
import { Button, Field, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { supabase } from "@/lib/supabase";

// Students sign in with the username and 6-digit PIN their parent set.
export default function ChildLogin() {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const tokens = await api<{ access_token: string; refresh_token: string }>("/api/v1/auth/learner", {
        json: { username: username.trim().toLowerCase(), pin },
        auth: false,
      });
      const { error } = await supabase.auth.setSession(tokens);
      if (error) throw new Error("Something went wrong. Please try again.");
      router.replace("/");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Student sign in">
      <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" />
      <Field
        label="PIN"
        value={pin}
        onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        hint="6 digits"
      />
      {error ? <Notice>{error}</Notice> : null}
      <Button label="Sign in" onPress={submit} busy={busy} disabled={!username.trim() || pin.length !== 6} />
      <P muted>Forgotten your PIN? Ask your parent to reset it in their Markwise app.</P>
    </Screen>
  );
}
