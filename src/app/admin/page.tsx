import Link from "next/link";
import { Card, Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Content · Markwise admin" };

export default async function AdminHome() {
  const { supabase, user } = await requireRole("admin");
  const [{ data: courses }, { count: items }, { count: questions }] = await Promise.all([
    supabase.from("courses").select("id, name, is_live, topics(count)").order("name"),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("status", "in_review").neq("author_id", user.id),
    supabase.from("questions").select("id", { count: "exact", head: true }).eq("status", "in_review").neq("author_id", user.id),
  ]);
  const waiting = (items ?? 0) + (questions ?? 0);

  return (
    <Page wide title="Content">
      <Card>
        <p className="text-base">
          {waiting === 0 ? "Nothing is waiting for you to check." : `${waiting} item${waiting === 1 ? " is" : "s are"} waiting for you to check.`}{" "}
          <Link href="/admin/review" className="font-semibold text-indigo-800 underline">
            Open the review queue
          </Link>
        </p>
      </Card>
      {(courses ?? []).map((c) => {
        const topicCount = (c.topics as unknown as { count: number }[])[0]?.count ?? 0;
        return (
          <Card key={c.id}>
            <Link href={`/admin/courses/${c.id}`} className="text-lg font-semibold text-indigo-800 underline">
              {c.name}
            </Link>
            <p className="text-sm text-slate-700">
              {topicCount} topic{topicCount === 1 ? "" : "s"} · {c.is_live ? "open to families" : "hidden from families"}
            </p>
          </Card>
        );
      })}
    </Page>
  );
}
