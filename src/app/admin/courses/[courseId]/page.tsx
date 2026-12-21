import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, Checkbox, Field, Input, Page, StatusBadge } from "@/components/ui";
import { TARGETS } from "@/lib/admin/content";
import { requireRole } from "@/lib/auth";
import { saveTopic } from "../../content-actions";

export const metadata = { title: "Course · Markwise admin" };

type Completeness = {
  topic_id: string;
  explanations_first: number;
  explanations_revision: number;
  worked_examples: number;
  common_mistakes: number;
  questions: number;
  questions_easy: number;
  questions_medium: number;
  questions_exam: number;
  awaiting_review: number;
};

// What's still missing for a topic to meet the brief's content checklist.
function gaps(c: Completeness | undefined) {
  if (!c) return ["everything"];
  const out: string[] = [];
  if (!c.explanations_first) out.push("first-time explanation");
  if (!c.explanations_revision) out.push("revision explanation");
  if (c.worked_examples < TARGETS.workedExamples) out.push(`${TARGETS.workedExamples - c.worked_examples} worked example(s)`);
  if (!c.common_mistakes) out.push("common mistakes");
  if (c.questions < TARGETS.questions) out.push(`${TARGETS.questions - c.questions} question(s)`);
  if (!c.questions_easy || !c.questions_medium || !c.questions_exam) out.push("a spread of easy, medium and exam questions");
  return out;
}

export default async function CoursePage({ params }: PageProps<"/admin/courses/[courseId]">) {
  const { courseId } = await params;
  const { supabase } = await requireRole("admin");
  const { data: course } = await supabase.from("courses").select("id, name, tiers").eq("id", courseId).maybeSingle();
  if (!course) notFound();

  const [{ data: topics }, { data: completeness }] = await Promise.all([
    supabase.from("topics").select("id, spec_ref, title, status, tiers").eq("course_id", courseId).order("sort_order").order("spec_ref"),
    supabase.from("topic_completeness").select("*").eq("course_id", courseId),
  ]);
  const byTopic = new Map((completeness as Completeness[] | null ?? []).map((c) => [c.topic_id, c]));

  return (
    <Page wide title={course.name} intro={`${topics?.length ?? 0} topics. Counts include live content only.`}>
      {(topics ?? []).map((t) => {
        const c = byTopic.get(t.id);
        const missing = gaps(c);
        return (
          <Card key={t.id}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-slate-600">{t.spec_ref}</span>
              <Link href={`/admin/topics/${t.id}`} className="text-lg font-semibold text-indigo-800 underline">
                {t.title}
              </Link>
              <StatusBadge status={t.status} />
            </div>
            <p className="mt-1 text-sm text-slate-700">
              {c?.questions ?? 0} questions · {c?.worked_examples ?? 0} worked examples · {c?.common_mistakes ?? 0} common mistakes
              {c?.awaiting_review ? ` · ${c.awaiting_review} awaiting check` : ""}
            </p>
            <p className={`mt-1 text-sm ${missing.length ? "text-amber-800" : "text-emerald-800"}`}>
              {missing.length ? `Still needs: ${missing.join(", ")}.` : "Meets the content checklist."}
            </p>
          </Card>
        );
      })}

      <details className="rounded-xl border border-slate-300 bg-white p-4" open={!topics?.length}>
        <summary className="cursor-pointer text-base font-semibold">Add a topic</summary>
        <ActionForm action={saveTopic} className="mt-4 space-y-4">
          <input type="hidden" name="course_id" value={course.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Spec reference" hint="For example: N1">
              <Input name="spec_ref" required />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Plain-English title">
                <Input name="title" required />
              </Field>
            </div>
          </div>
          {course.tiers.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Tiers this topic is on</legend>
              {course.tiers.map((tier: string) => (
                <Checkbox key={tier} name="tiers" value={tier} defaultChecked label={tier} />
              ))}
            </fieldset>
          )}
          <Field label="Order" hint="Lower numbers come first.">
            <Input name="sort_order" type="number" defaultValue={(topics?.length ?? 0) * 10} />
          </Field>
          <SubmitButton>Add topic</SubmitButton>
        </ActionForm>
      </details>
    </Page>
  );
}
