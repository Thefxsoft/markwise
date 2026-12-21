import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { ButtonLink, Card, Checkbox, Field, Input, Page, Select, StatusBadge } from "@/components/ui";
import { DIFFICULTY_LABEL, KIND_LABEL } from "@/lib/admin/content";
import { requireRole } from "@/lib/auth";
import { addPrerequisite, removePrerequisite, saveTopic } from "../../content-actions";

export const metadata = { title: "Topic · Markwise admin" };

export default async function TopicPage({ params }: PageProps<"/admin/topics/[topicId]">) {
  const { topicId } = await params;
  const { supabase } = await requireRole("admin");
  const { data: topic } = await supabase
    .from("topics")
    .select("id, course_id, spec_ref, title, tiers, sort_order, status, courses(name, tiers)")
    .eq("id", topicId)
    .maybeSingle();
  if (!topic) notFound();
  const course = topic.courses as unknown as { name: string; tiers: string[] };

  const [{ data: items }, { data: questions }, { data: prereqs }, { data: siblings }] = await Promise.all([
    supabase.from("content_items").select("id, kind, title, body, status").eq("topic_id", topicId).order("kind").order("sort_order"),
    supabase.from("questions").select("id, difficulty, tier, body, marks, status").eq("topic_id", topicId).order("difficulty").order("created_at"),
    supabase.from("topic_prerequisites").select("prerequisite_id").eq("topic_id", topicId),
    supabase.from("topics").select("id, spec_ref, title").eq("course_id", topic.course_id).neq("id", topicId).order("sort_order"),
  ]);
  const prereqIds = new Set((prereqs ?? []).map((p) => p.prerequisite_id));
  const topicName = new Map((siblings ?? []).map((s) => [s.id, `${s.spec_ref} ${s.title}`]));

  return (
    <Page wide title={`${topic.spec_ref} ${topic.title}`} intro={<Link href={`/admin/courses/${topic.course_id}`} className="underline">{course.name}</Link>}>
      <details className="rounded-xl border border-slate-300 bg-white p-4">
        <summary className="cursor-pointer text-base font-semibold">
          Topic details <StatusBadge status={topic.status} />
        </summary>
        <ActionForm action={saveTopic} className="mt-4 space-y-4">
          <input type="hidden" name="id" value={topic.id} />
          <input type="hidden" name="course_id" value={topic.course_id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Spec reference"><Input name="spec_ref" defaultValue={topic.spec_ref} required /></Field>
            <div className="sm:col-span-2"><Field label="Plain-English title"><Input name="title" defaultValue={topic.title} required /></Field></div>
          </div>
          {course.tiers.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Tiers</legend>
              {course.tiers.map((tier) => (
                <Checkbox key={tier} name="tiers" value={tier} defaultChecked={topic.tiers.includes(tier)} label={tier} />
              ))}
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Order"><Input name="sort_order" type="number" defaultValue={topic.sort_order} /></Field>
            <Field label="Status" hint="Only live topics are taught.">
              <Select name="status" defaultValue={topic.status}>
                <option value="draft">Draft</option>
                <option value="live">Live</option>
                <option value="retired">Retired</option>
              </Select>
            </Field>
          </div>
          <SubmitButton>Save topic</SubmitButton>
        </ActionForm>
      </details>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Prerequisites</h2>
        <p className="text-base text-slate-700">The tutor steps back to these when a gap shows.</p>
        {[...prereqIds].map((id) => (
          <ActionForm key={id} action={removePrerequisite} className="flex items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2">
            <input type="hidden" name="topic_id" value={topic.id} />
            <input type="hidden" name="prerequisite_id" value={id} />
            <span className="text-base">{topicName.get(id)}</span>
            <button className="min-h-10 text-base font-semibold text-red-800 underline">Remove</button>
          </ActionForm>
        ))}
        {(siblings ?? []).some((s) => !prereqIds.has(s.id)) && (
          <ActionForm action={addPrerequisite} className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <input type="hidden" name="topic_id" value={topic.id} />
            <Select name="prerequisite_id" defaultValue="" aria-label="Topic to add as a prerequisite">
              <option value="" disabled>Choose a topic</option>
              {(siblings ?? []).filter((s) => !prereqIds.has(s.id)).map((s) => (
                <option key={s.id} value={s.id}>{s.spec_ref} {s.title}</option>
              ))}
            </Select>
            <SubmitButton>Add prerequisite</SubmitButton>
          </ActionForm>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Explanations, examples and mistakes</h2>
        {(items ?? []).map((i) => (
          <Card key={i.id}>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/content/${i.id}`} className="text-base font-semibold text-indigo-800 underline">
                {KIND_LABEL[i.kind]}{i.title ? `: ${i.title}` : ""}
              </Link>
              <StatusBadge status={i.status} />
            </div>
            <p className="mt-1 line-clamp-2 text-sm text-slate-700">{i.body}</p>
          </Card>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(KIND_LABEL).map(([kind, label]) => (
            <ButtonLink key={kind} variant="secondary" href={`/admin/topics/${topic.id}/content/new?kind=${kind}`}>
              Add {label.toLowerCase()}
            </ButtonLink>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Questions ({questions?.length ?? 0})</h2>
        {(questions ?? []).map((q) => (
          <Card key={q.id}>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/questions/${q.id}`} className="text-base font-semibold text-indigo-800 underline">
                {DIFFICULTY_LABEL[q.difficulty]} · {q.marks} mark{q.marks === 1 ? "" : "s"}{q.tier ? ` · ${q.tier}` : ""}
              </Link>
              <StatusBadge status={q.status} />
            </div>
            <p className="mt-1 line-clamp-2 text-sm text-slate-700">{q.body}</p>
          </Card>
        ))}
        <ButtonLink href={`/admin/topics/${topic.id}/questions/new`}>Add a question</ButtonLink>
      </section>
    </Page>
  );
}
