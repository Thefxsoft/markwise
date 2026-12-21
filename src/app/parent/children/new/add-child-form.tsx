"use client";
import { useActionState, useState } from "react";
import { CourseFields } from "@/components/course-fields";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Notice, Select } from "@/components/ui";
import { addChild } from "./actions";

type Course = { id: string; name: string; tiers: string[]; grades: string[] };
export type StageOption = { code: string; name: string; years: number[]; courses: Course[] };

export function AddChildForm({ stages }: { stages: StageOption[] }) {
  const [state, action] = useActionState(addChild, undefined);
  const [stageCode, setStageCode] = useState(stages[0]?.code ?? "");
  const stage = stages.find((s) => s.code === stageCode);

  return (
    <form action={action} className="space-y-5">
      {state?.error && <Notice>{state.error}</Notice>}
      <Field label="Child's first name" hint="First name only. We don't ask for surnames, schools or dates of birth.">
        <Input name="first_name" maxLength={40} autoComplete="off" required />
      </Field>
      {stages.length > 1 ? (
        <Field label="Stage">
          <Select name="stage_code" value={stageCode} onChange={(e) => setStageCode(e.target.value)}>
            {stages.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="stage_code" value={stageCode} />
      )}
      {stage && (
        <>
          <Field label="Year group">
            <Select name="year_group" key={stage.code} required defaultValue="">
              <option value="" disabled>
                Choose a year
              </option>
              {stage.years.map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </Select>
          </Field>
          <CourseFields key={`c-${stage.code}`} courses={stage.courses} />
        </>
      )}
      <fieldset className="space-y-4 rounded-xl border border-slate-300 bg-white p-4">
        <legend className="px-1 text-base font-semibold">Your child&apos;s login</legend>
        <Field label="Username" hint="Letters and numbers, no real surname. For example: mia10.">
          <Input name="username" autoComplete="off" autoCapitalize="none" maxLength={24} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="6-digit PIN">
            <Input name="pin" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="new-password" required />
          </Field>
          <Field label="PIN again">
            <Input name="pin_confirm" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="new-password" required />
          </Field>
        </div>
      </fieldset>
      <SubmitButton pendingText="Adding…">Add child</SubmitButton>
    </form>
  );
}
