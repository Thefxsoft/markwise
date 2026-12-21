import { router } from "expo-router";
import { useState } from "react";
import { Button, Field, Notice, P, Screen } from "@/components/ui";
import { supabase } from "@/lib/supabase";

// Email and password for parents and adult learners.
export default function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    const creds = { email: email.trim(), password };
    const { data, error } =
      mode === "in" ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds);
    setBusy(false);
    if (error) {
      setError(mode === "in" ? "That email and password don't match." : error.message);
      return;
    }
    if (!data.session) {
      setInfo("Check your email for a link to confirm your address, then sign in.");
      setMode("in");
      return;
    }
    router.replace("/");
  };

  return (
    <Screen title={mode === "in" ? "Sign in" : "Create an account"}>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={mode === "in" ? "current-password" : "new-password"}
        textContentType={mode === "in" ? "password" : "newPassword"}
        hint={mode === "up" ? "At least 8 characters." : undefined}
      />
      {error ? <Notice>{error}</Notice> : null}
      {info ? <Notice tone="info">{info}</Notice> : null}
      <Button
        label={mode === "in" ? "Sign in" : "Create account"}
        onPress={submit}
        busy={busy}
        disabled={!email.trim() || password.length < (mode === "up" ? 8 : 1)}
      />
      <Button
        label={mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
        variant="secondary"
        onPress={() => setMode(mode === "in" ? "up" : "in")}
      />
      <P muted>Children don&apos;t sign up themselves. A parent creates the account and adds them.</P>
    </Screen>
  );
}
