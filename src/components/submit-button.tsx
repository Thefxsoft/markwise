"use client";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

export function SubmitButton({ children, pendingText = "Please wait…" }: { children: React.ReactNode; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} aria-disabled={pending}>
      {pending ? pendingText : children}
    </Button>
  );
}
