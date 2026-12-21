"use client";
import { useActionState, type ReactNode } from "react";
import { Notice } from "@/components/ui";
import type { FormState } from "@/lib/form";

// A form backed by a server action that returns FormState. Shows the error or
// confirmation above the fields.
export function ActionForm({
  action,
  children,
  className = "space-y-4",
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {state?.error && <Notice>{state.error}</Notice>}
      {state?.message && <Notice tone="info">{state.message}</Notice>}
      {children}
    </form>
  );
}
