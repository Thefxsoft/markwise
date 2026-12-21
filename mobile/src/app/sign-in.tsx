import { router } from "expo-router";
import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, colours, Field, Notice, P, Screen } from "@/components/ui";
import { errorText } from "@/lib/api";
import { appleAvailable, signInWithApple, signInWithGoogle } from "@/lib/social-sign-in";
import { supabase } from "@/lib/supabase";

// Email and password, Apple or Google, for parents and adult learners.
export default function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [apple, setApple] = useState(false);
  useEffect(() => {
    void appleAvailable().then(setApple);
  }, []);

  const social = async (run: () => Promise<"ok" | "cancelled">) => {
    setError(null);
    try {
      if ((await run()) === "ok") router.replace("/");
    } catch (e) {
      setError(errorText(e));
    }
  };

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
      {apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={mode === "in" ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN : AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={12}
          style={{ height: 52 }}
          onPress={() => void social(signInWithApple)}
        />
      ) : null}
      <Button label="Continue with Google" variant="secondary" onPress={() => void social(signInWithGoogle)} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colours.line }} />
        <P muted>or with email</P>
        <View style={{ flex: 1, height: 1, backgroundColor: colours.line }} />
      </View>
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
