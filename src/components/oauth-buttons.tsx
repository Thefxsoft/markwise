"use client";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

// Google and Apple sign-in. Each provider must be switched on in Supabase Auth.
export function OAuthButtons() {
  async function go(provider: "google" | "apple") {
    await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }
  return (
    <div className="space-y-3">
      <Button type="button" variant="secondary" onClick={() => go("google")}>
        Continue with Google
      </Button>
      <Button type="button" variant="secondary" onClick={() => go("apple")}>
        Continue with Apple
      </Button>
    </div>
  );
}
