"use client";
import Link from "next/link";
import { useActionState } from "react";
import { CourseFields } from "@/components/course-fields";
import { SubmitButton } from "@/components/submit-button";
import { Checkbox, Field, Input, Notice, Select } from "@/components/ui";
import { createAdultAccount } from "../actions";

type Course = { id: string; name: string; tiers: string[]; grades: string[] };

export function AdultForm({ courses }: { courses: Course[] }) {
  const [state, action] = useActionState(createAdultAccount, undefined);
  return (
    <form action={action} className="space-y-5">
      {state?.error && <Notice>{state.error}</Notice>}
      <Field label="Your first name">
        <Input name="first_name" autoComplete="given-name" maxLength={40} required />
      </Field>
      <CourseFields courses={courses} gradesLabel="Grade you have now" />
      <Field label="What are you working towards?" hint="For example: a GCSE resit next summer.">
        <Input name="goal" maxLength={200} />
      </Field>
      <Field label="Lesson length">
        <Select name="lesson_minutes" defaultValue="30">
          {[15, 20, 25, 30, 45, 60].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </Select>
      </Field>
      <Checkbox name="adult" required label="I am 18 or over and studying for myself." />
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
      <SubmitButton>Continue</SubmitButton>
    </form>
  );
}
