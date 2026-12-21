import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentRules } from "@/components/content-rules";
import { QuestionForm } from "@/components/question-form";
import { Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "New question · Markwise admin" };

export default async function NewQuestionPage({ params }: PageProps<"/admin/topics/[topicId]/questions/new">) {
  const { topicId } = await params;
  const { supabase } = await requireRole("admin");
  const { data: topic } = await supabase.from("topics").select("id, spec_ref, title, tiers").eq("id", topicId).maybeSingle();
  if (!topic) notFound();

  return (
    <Page wide title="New question" intro={<Link href={`/admin/topics/${topic.id}`} className="underline">{topic.spec_ref} {topic.title}</Link>}>
      <ContentRules />
      <QuestionForm topicId={topic.id} tiers={topic.tiers} />
    </Page>
  );
}
