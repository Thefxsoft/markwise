import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, Field, Input, Page, Select, Textarea } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { addCourse, addExamBoard, addSubject, setCourseLive, updateStage } from "../catalogue-actions";

export const metadata = { title: "Stages and courses · Markwise admin" };

export default async function CataloguePage() {
  const { supabase } = await requireRole("admin");
  const [{ data: stages }, { data: subjects }, { data: boards }, { data: courses }] = await Promise.all([
    supabase.from("stages").select("*").order("sort_order"),
    supabase.from("subjects").select("id, code, name").order("name"),
    supabase.from("exam_boards").select("id, code, name").order("name"),
    supabase.from("courses").select("id, name, stage_code, tiers, grades, is_live").order("stage_code").order("name"),
  ]);

  return (
    <Page wide title="Stages and courses" intro="A new stage, subject or exam board is a change here plus content. No code changes.">
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Courses</h2>
        {(courses ?? []).map((c) => (
          <Card key={c.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link href={`/admin/courses/${c.id}`} className="text-lg font-semibold text-indigo-800 underline">
                  {c.name}
                </Link>
                <p className="text-sm text-slate-600">
                  Stage {c.stage_code}
                  {c.tiers.length ? ` · tiers ${c.tiers.join(", ")}` : ""}
                  {c.grades.length ? ` · grades ${c.grades.join(", ")}` : ""}
                </p>
              </div>
              <ActionForm action={setCourseLive} className="w-44">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="live" value={String(!c.is_live)} />
                <SubmitButton>{c.is_live ? "Switch off" : "Switch on"}</SubmitButton>
              </ActionForm>
            </div>
            <p className="mt-1 text-sm">{c.is_live ? "Open to families" : "Hidden from families"}</p>
          </Card>
        ))}
        <details className="rounded-xl border border-slate-300 bg-white p-4">
          <summary className="cursor-pointer text-base font-semibold">Add a course</summary>
          <ActionForm action={addCourse} className="mt-4 space-y-4">
            <Field label="Course name" hint="For example: GCSE Maths (Edexcel)">
              <Input name="name" required />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Stage">
                <Select name="stage_code" required>
                  {(stages ?? []).map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Subject">
                <Select name="subject_id" required>
                  {(subjects ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Exam board">
                <Select name="exam_board_id">
                  <option value="">None</option>
                  {(boards ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Tiers" hint="Comma separated, or leave blank. For example: foundation, higher">
              <Input name="tiers" />
            </Field>
            <Field label="Grades, lowest first" hint="Comma separated. For example: 1, 2, 3, 4, 5, 6, 7, 8, 9">
              <Input name="grades" />
            </Field>
            <SubmitButton>Add course</SubmitButton>
          </ActionForm>
        </details>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Subjects and exam boards</h2>
        <p className="text-base text-slate-700">
          Subjects: {(subjects ?? []).map((s) => s.name).join(", ") || "none"}. Exam boards:{" "}
          {(boards ?? []).map((b) => b.name).join(", ") || "none"}.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <ActionForm action={addSubject}>
              <h3 className="text-base font-semibold">Add a subject</h3>
              <Field label="Name"><Input name="name" required /></Field>
              <Field label="Code" hint="For example: combined_science"><Input name="code" required /></Field>
              <SubmitButton>Add subject</SubmitButton>
            </ActionForm>
          </Card>
          <Card>
            <ActionForm action={addExamBoard}>
              <h3 className="text-base font-semibold">Add an exam board</h3>
              <Field label="Name"><Input name="name" required /></Field>
              <Field label="Code" hint="For example: edexcel"><Input name="code" required /></Field>
              <SubmitButton>Add exam board</SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Stages</h2>
        {(stages ?? []).map((s) => (
          <details key={s.code} className="rounded-xl border border-slate-300 bg-white p-4">
            <summary className="cursor-pointer text-base font-semibold">
              {s.name} {s.is_live ? "· live" : "· not live"}
            </summary>
            <ActionForm action={updateStage} className="mt-4 space-y-4">
              <input type="hidden" name="code" value={s.code} />
              <Field label="Name"><Input name="name" defaultValue={s.name} required /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Lesson minutes" hint="Blank: learner chooses">
                  <Input name="lesson_minutes" type="number" min={10} max={90} defaultValue={s.lesson_minutes ?? ""} />
                </Field>
                <Field label="Longest spoken turn (s)">
                  <Input name="max_turn_seconds" type="number" min={5} max={60} defaultValue={s.max_turn_seconds} required />
                </Field>
                <Field label="Break prompt after (min)">
                  <Input name="break_after_minutes" type="number" min={10} max={120} defaultValue={s.break_after_minutes} required />
                </Field>
              </div>
              <Field label="Tutor style" hint="Given to the tutor at the start of each lesson.">
                <Textarea name="tutor_style" rows={2} defaultValue={s.tutor_style} required />
              </Field>
              <Field label="Open to families">
                <Select name="is_live" defaultValue={String(s.is_live)}>
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </Select>
              </Field>
              <p className="text-sm text-slate-600">
                Years {s.min_year ?? "–"} to {s.max_year ?? "–"} · {s.account_model === "self" ? "own account" : "parent account"} ·
                can take {s.allowed_course_stages.join(", ")} courses
              </p>
              <SubmitButton>Save {s.name}</SubmitButton>
            </ActionForm>
          </details>
        ))}
      </section>
    </Page>
  );
}
