import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentItemForm } from "@/components/content-item-form";
import { ContentRules } from "@/components/content-rules";
import { Page } from "@/components/ui";
import { KIND_LABEL } from "@/lib/admin/content";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "New content · Markwise admin" };

export default async function NewContentPage({ params, searchParams }: PageProps<"/admin/topics/[topicId]/content/new">) {
  const { topicId } = await params;
  const { kind } = await searchParams;
  const { supabase } = await requireRole("admin");
  const { data: topic } = await supabase.from("topics").select("id, spec_ref, title").eq("id", topicId).maybeSingle();
  if (!topic) notFound();
  const k = typeof kind === "string" && kind in KIND_LABEL ? kind : "explanation_first";

  return (
    <Page wide title={`New ${KIND_LABEL[k].toLowerCase()}`} intro={<Link href={`/admin/topics/${topic.id}`} className="underline">{topic.spec_ref} {topic.title}</Link>}>
      <ContentRules />
      <ContentItemForm topicId={topic.id} item={{ kind: k }} />
    </Page>
  );
}
