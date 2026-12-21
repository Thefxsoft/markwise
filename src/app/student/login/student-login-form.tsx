"use client";
import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Notice } from "@/components/ui";
import { studentLogIn } from "./actions";

export function StudentLoginForm() {
  const [state, action] = useActionState(studentLogIn, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Notice>{state.error}</Notice>}
      <Field label="Username">
        <Input name="username" autoComplete="username" autoCapitalize="none" required />
      </Field>
      <Field label="PIN">
        <Input name="pin" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="current-password" required />
      </Field>
      <SubmitButton pendingText="Logging in…">Log in</SubmitButton>
    </form>
  );
}
