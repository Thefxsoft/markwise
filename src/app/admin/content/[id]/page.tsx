import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentItemForm } from "@/components/content-item-form";
import { ContentRules } from "@/components/content-rules";
import { Page } from "@/components/ui";
import { WorkflowPanel } from "@/components/workflow-panel";
import { adminNames, KIND_LABEL } from "@/lib/admin/content";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Content · Markwise admin" };

export default async function ContentItemPage({ params }: PageProps<"/admin/content/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireRole("admin");
  const { data: item } = await supabase
    .from("content_items")
    .select("*, topics(id, spec_ref, title)")
    .eq("id", id)
    .maybeSingle();
  if (!item) notFound();
  const topic = item.topics as { id: string; spec_ref: string; title: string };
  const names = await adminNames(supabase);

  return (
    <Page wide title={KIND_LABEL[item.kind]} intro={<Link href={`/admin/topics/${topic.id}`} className="underline">{topic.spec_ref} {topic.title}</Link>}>
      <WorkflowPanel
        table="content_items"
        id={item.id}
        status={item.status}
        authorId={item.author_id}
        checkerId={item.checker_id}
        checkedAt={item.checked_at}
        me={user.id}
        names={names}
      />
      <ContentRules />
      <ContentItemForm topicId={topic.id} item={item} />
    </Page>
  );
}
