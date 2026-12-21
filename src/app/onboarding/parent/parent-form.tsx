"use client";
import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Card, Checkbox, Field, Input, Notice } from "@/components/ui";
import { createParentAccount } from "../actions";

export function ParentForm() {
  const [state, action] = useActionState(createParentAccount, undefined);
  return (
    <form action={action} className="space-y-5">
      {state?.error && <Notice>{state.error}</Notice>}
      <Field label="Your first name">
        <Input name="first_name" autoComplete="given-name" maxLength={40} required />
      </Field>
      <Checkbox
        name="guardian"
        required
        label="I am the parent or legal guardian of the child I'm adding, and I am 18 or over."
      />
      <Checkbox
        name="terms"
        required
        label={
          <>
            I accept the{" "}
            <Link href="/terms" className="font-semibold text-indigo-800 underline" target="_blank">
              terms
            </Link>{" "}
            and the{" "}
            <Link href="/privacy" className="font-semibold text-indigo-800 underline" target="_blank">
              privacy notice
            </Link>
            .
          </>
        }
      />
      <Card>
        <h2 className="text-base font-semibold">For your child to read</h2>
        <p className="mt-1 text-base text-slate-700">
          Markwise is an AI tutor, not a person. It only knows your first name, your year and how your learning is
          going. Your parent can read your lessons. Nobody else can talk to you on Markwise.{" "}
          <Link href="/privacy/children" className="font-semibold text-indigo-800 underline" target="_blank">
            Read more
          </Link>
        </p>
      </Card>
      <SubmitButton>Continue</SubmitButton>
    </form>
  );
}
