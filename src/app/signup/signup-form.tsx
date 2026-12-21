"use client";
import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Notice } from "@/components/ui";
import { signUp } from "./actions";

export function SignupForm() {
  const [state, action] = useActionState(signUp, undefined);
  if (state?.message) return <Notice tone="info">{state.message}</Notice>;
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Notice>{state.error}</Notice>}
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" hint="At least 10 characters.">
        <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}
