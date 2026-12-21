import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, Checkbox, Field, Page, Select, Textarea } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailParent, updateFlag } from "../../flag-actions";

export const metadata = { title: "Flag · Markwise admin" };

const KIND = { safeguarding: "Safeguarding", mistake: "Reported mistake", teacher_review: "Teacher review" } as const;

export default async function FlagPage({ params }: PageProps<"/admin/flags/[id]">) {
  const { supabase } = await requireRole("admin");
  const { id } = await params;
  const { data: flag } = await supabase
    .from("flags")
    .select("id, kind, status, raised_by, reason, notes, notify_parent, created_at, due_at, reviewed_at, parent_notified_at, lesson_id, question_id, learners(first_name, stage_code, year_group, is_account_holder)")
    .eq("id", id)
    .maybeSingle();
  if (!flag) notFound();
  const learner = flag.learners as unknown as { first_name: string; stage_code: string; year_group: number | null; is_account_holder: boolean } | null;

  // The full transcript, including moderation results the parent can't see.
  // Only reachable after the admin check above.
  const { data: turns } = flag.lesson_id
    ? await createAdminClient().from("lesson_turns").select("seq, speaker, text, moderation, created_at").eq("lesson_id", flag.lesson_id).order("seq")
    : { data: [] };
  const fmt = (t: string | null) => (t ? new Date(t).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }) : "–");

  return (
    <Page wide title={`${KIND[flag.kind as keyof typeof KIND]} flag`}>
      <Card>
        <p className="text-base">
          <strong>{learner?.first_name ?? "Learner"}</strong>, {learner?.is_account_holder ? "adult learner" : `Year ${learner?.year_group ?? "?"}`} · raised by {flag.raised_by} on {fmt(flag.created_at)}
        </p>
        <p className="text-sm text-slate-700">Due {fmt(flag.due_at)} · status {flag.status.replace("_", " ")}{flag.reviewed_at ? ` · reviewed ${fmt(flag.reviewed_at)}` : ""}</p>
        {flag.reason && <p className="mt-2 text-base text-slate-900">{flag.reason}</p>}
        {flag.question_id && (
          <Link href={`/admin/questions/${flag.question_id}`} className="text-base text-indigo-800 underline">
            Open the question
          </Link>
        )}
      </Card>

      <ActionForm action={updateFlag}>
        <input type="hidden" name="id" value={flag.id} />
        <Field label="Status">
          <Select name="status" defaultValue={flag.status}>
            <option value="open">Open</option>
            <option value="in_review">In review</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed (no concern)</option>
          </Select>
        </Field>
        <Field label="Notes" hint="What you checked and what was done. Needed to close the flag.">
          <Textarea name="notes" rows={4} defaultValue={flag.notes ?? ""} />
        </Field>
        {flag.kind === "safeguarding" && !learner?.is_account_holder && (
          <Checkbox name="about_home" defaultChecked={!flag.notify_parent} label="The concern may involve someone at home, so the parent must not be told" />
        )}
        <SubmitButton>Save</SubmitButton>
      </ActionForm>

      {flag.kind === "safeguarding" && !learner?.is_account_holder && (
        <Card>
          <p className="text-base font-semibold">Tell the parent</p>
          {flag.parent_notified_at ? (
            <p className="text-base text-slate-700">Emailed on {fmt(flag.parent_notified_at)}.</p>
          ) : (
            <ActionForm action={emailParent}>
              <input type="hidden" name="id" value={flag.id} />
              <p className="text-sm text-slate-700">
                Sends a short email saying the lesson was paused and reviewed, without what was said. Only after the review is closed, and never when the concern may involve home.
              </p>
              <SubmitButton>Email the parent</SubmitButton>
            </ActionForm>
          )}
        </Card>
      )}

      {(turns ?? []).length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Transcript</h2>
          {(turns ?? []).map((t) => {
            const m = (t.moderation ?? {}) as { verdict?: string; categories?: string[]; blocked_text?: string; safeguarding_rule?: boolean };
            const marked = m.safeguarding_rule || (m.verdict && m.verdict !== "ok");
            return (
              <div key={t.seq} className={`rounded-lg border p-3 ${marked ? "border-red-300 bg-red-50" : "border-slate-200 bg-white"}`}>
                <p className="text-sm font-semibold text-slate-600">
                  {t.speaker} · {fmt(t.created_at)}
                  {m.safeguarding_rule ? " · keyword rule" : ""}
                  {m.verdict && m.verdict !== "ok" ? ` · moderation: ${m.verdict}${m.categories?.length ? ` (${m.categories.join(", ")})` : ""}` : ""}
                </p>
                <p className="whitespace-pre-wrap text-base">{t.text}</p>
                {m.blocked_text && <p className="mt-1 whitespace-pre-wrap text-sm text-red-800">Blocked reply: {m.blocked_text}</p>}
              </div>
            );
          })}
        </section>
      )}
    </Page>
  );
}
