import Link from "next/link";
import { Card, Page } from "@/components/ui";
import { adminNames, DIFFICULTY_LABEL, KIND_LABEL } from "@/lib/admin/content";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Review queue · Markwise admin" };

// Content waiting for a second teacher. Your own work is listed separately,
// because you can't approve it. Safeguarding, reported mistakes and teacher-review flags are under Flags.
export default async function ReviewPage() {
  const { supabase, user } = await requireRole("admin");
  const [{ data: items }, { data: questions }, names] = await Promise.all([
    supabase.from("content_items").select("id, kind, title, body, author_id, updated_at, topics(spec_ref, title)").eq("status", "in_review").order("updated_at"),
    supabase.from("questions").select("id, difficulty, body, author_id, updated_at, topics(spec_ref, title)").eq("status", "in_review").order("updated_at"),
    adminNames(supabase),
  ]);

  type Row = { href: string; label: string; preview: string; author: string | null; topic: string; at: string };
  const rows: Row[] = [
    ...(items ?? []).map((i) => ({
      href: `/admin/content/${i.id}`,
      label: KIND_LABEL[i.kind] + (i.title ? `: ${i.title}` : ""),
      preview: i.body,
      author: i.author_id,
      topic: topicLabel(i.topics),
      at: i.updated_at,
    })),
    ...(questions ?? []).map((q) => ({
      href: `/admin/questions/${q.id}`,
      label: `Question, ${DIFFICULTY_LABEL[q.difficulty].toLowerCase()}`,
      preview: q.body,
      author: q.author_id,
      topic: topicLabel(q.topics),
      at: q.updated_at,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const forMe = rows.filter((r) => r.author !== user.id);
  const mine = rows.filter((r) => r.author === user.id);

  const list = (rs: Row[]) =>
    rs.map((r) => (
      <Card key={r.href}>
        <Link href={r.href} className="text-base font-semibold text-indigo-800 underline">{r.label}</Link>
        <p className="text-sm text-slate-600">
          {r.topic} · by {r.author === user.id ? "you" : (names.get(r.author ?? "") ?? "unknown")} · sent {new Date(r.at).toLocaleDateString("en-GB")}
        </p>
        <p className="mt-1 line-clamp-2 text-sm text-slate-700">{r.preview}</p>
      </Card>
    ));

  return (
    <Page wide title="Review queue" intro="Check each item against the worked solution before approving it.">
      <h2 className="text-xl font-semibold">For you to check ({forMe.length})</h2>
      {forMe.length ? list(forMe) : <p className="text-base text-slate-700">Nothing waiting.</p>}
      {mine.length > 0 && (
        <>
          <h2 className="text-xl font-semibold">Yours, waiting for someone else ({mine.length})</h2>
          {list(mine)}
        </>
      )}
    </Page>
  );
}

function topicLabel(t: unknown) {
  const topic = (Array.isArray(t) ? t[0] : t) as { spec_ref: string; title: string } | null;
  return topic ? `${topic.spec_ref} ${topic.title}` : "";
}
