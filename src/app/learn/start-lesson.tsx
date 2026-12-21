"use client";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { startLesson } from "./lesson/actions";

export function StartLesson() {
  return (
    <ActionForm action={startLesson}>
      <SubmitButton pendingText="Starting your lesson…">Start a text lesson</SubmitButton>
    </ActionForm>
  );
}
