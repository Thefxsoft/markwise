import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentRules } from "@/components/content-rules";
import { QuestionForm } from "@/components/question-form";
import { Page } from "@/components/ui";
import { WorkflowPanel } from "@/components/workflow-panel";
import { adminNames } from "@/lib/admin/content";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Question · Markwise admin" };

export default async function QuestionPage({ params }: PageProps<"/admin/questions/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireRole("admin");
  const { data: q } = await supabase.from("questions").select("*, topics(id, spec_ref, title, tiers)").eq("id", id).maybeSingle();
  if (!q) notFound();
  const topic = q.topics as { id: string; spec_ref: string; title: string; tiers: string[] };
  const names = await adminNames(supabase);

  return (
    <Page wide title="Question" intro={<Link href={`/admin/topics/${topic.id}`} className="underline">{topic.spec_ref} {topic.title}</Link>}>
      <WorkflowPanel
        table="questions"
        id={q.id}
        status={q.status}
        authorId={q.author_id}
        checkerId={q.checker_id}
        checkedAt={q.checked_at}
        me={user.id}
        names={names}
      />
      <ContentRules />
      <QuestionForm topicId={topic.id} tiers={topic.tiers} question={q} />
    </Page>
  );
}
