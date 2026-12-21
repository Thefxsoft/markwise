import Link from "next/link";
import { Card, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Flags · Markwise admin" };

const KINDS = [
  { kind: "safeguarding", label: "Safeguarding", intro: "Review within one working day. Read the whole transcript before deciding." },
  { kind: "mistake", label: "Reported mistakes", intro: "Check the question or explanation and fix it within two working days." },
  { kind: "teacher_review", label: "Teacher review", intro: "The tutor was unsure, or moderation blocked a tutor reply." },
] as const;

export default async function FlagsPage({ searchParams }: PageProps<"/admin/flags">) {
  const { supabase } = await requireRole("admin");
  const sp = await searchParams;
  const current = KINDS.find((k) => k.kind === sp.kind) ?? KINDS[0];
  const showClosed = sp.closed === "1";

  const [{ data: counts }, { data: flags }] = await Promise.all([
    supabase.from("flags").select("kind").in("status", ["open", "in_review"]),
    supabase
      .from("flags")
      .select("id, status, raised_by, reason, created_at, due_at, question_id, learners(first_name, stage_code)")
      .eq("kind", current.kind)
      .in("status", showClosed ? ["resolved", "dismissed"] : ["open", "in_review"])
      .order(showClosed ? "reviewed_at" : "due_at", { ascending: !showClosed })
      .limit(100),
  ]);
  const open = (k: string) => (counts ?? []).filter((c) => c.kind === k).length;
  const now = new Date();

  return (
    <Page wide title="Flags" intro={current.intro}>
      <nav className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <Link
            key={k.kind}
            href={`/admin/flags?kind=${k.kind}`}
            className={`min-h-10 rounded-full border px-4 py-2 text-base font-semibold ${k.kind === current.kind ? "border-indigo-800 bg-indigo-800 text-white" : "border-slate-300 text-indigo-800"}`}
          >
            {k.label} ({open(k.kind)})
          </Link>
        ))}
      </nav>
      <Link href={`/admin/flags?kind=${current.kind}${showClosed ? "" : "&closed=1"}`} className="text-base text-indigo-800 underline">
        {showClosed ? "Show open flags" : "Show closed flags"}
      </Link>
      {(flags ?? []).length === 0 && <p className="text-base text-slate-700">Nothing here.</p>}
      {(flags ?? []).map((f) => {
        const learner = f.learners as unknown as { first_name: string; stage_code: string } | null;
        const overdue = !showClosed && f.due_at && new Date(f.due_at) < now;
        return (
          <Card key={f.id}>
            <Link href={`/admin/flags/${f.id}`} className="text-base font-semibold text-indigo-800 underline">
              {learner?.first_name ?? "Learner"} · raised by {f.raised_by}
            </Link>
            <p className={`text-sm ${overdue ? "font-semibold text-red-700" : "text-slate-600"}`}>
              {overdue ? "OVERDUE · " : ""}due {f.due_at ? new Date(f.due_at).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" }) : "–"} · {f.status.replace("_", " ")}
            </p>
            {f.reason && <p className="mt-1 line-clamp-2 text-sm text-slate-700">{f.reason}</p>}
          </Card>
        );
      })}
    </Page>
  );
}
