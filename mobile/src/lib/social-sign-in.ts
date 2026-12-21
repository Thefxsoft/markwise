import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { supabase } from "./supabase";

// Sign in with Apple (iPhone) and Google (both), for parents and adults only.
// Supabase checks the provider's token; no provider keys live in the app.

export const appleAvailable = () => (Platform.OS === "ios" ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false));

export async function signInWithApple(): Promise<"ok" | "cancelled"> {
  // Apple signs a hash of a one-time value; Supabase checks it against the raw value.
  const rawNonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return "cancelled";
    throw e;
  }
  if (!credential.identityToken) throw new Error("Apple didn't return a sign-in token. Please try again.");
  const { error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: credential.identityToken, nonce: rawNonce });
  if (error) throw new Error("Sign in with Apple didn't work. Please try again.");
  return "ok";
}

export async function signInWithGoogle(): Promise<"ok" | "cancelled"> {
  // Add this address (tutaira://auth-callback) to Supabase Auth's redirect URLs.
  const redirectTo = Linking.createURL("auth-callback");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new Error("Google sign-in isn't available right now.");
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return "cancelled";
  const code = new URL(result.url).searchParams.get("code");
  if (!code) throw new Error("Google sign-in didn't finish. Please try again.");
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw new Error("Google sign-in didn't finish. Please try again.");
  return "ok";
}
