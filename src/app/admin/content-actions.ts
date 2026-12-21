"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbError } from "@/lib/admin/errors";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";

const uuid = z.string().uuid();
const optionalUuid = z.preprocess((v) => (v === "" ? undefined : v), uuid.optional());

// ---------------------------------------------------------------------------
// Topics
// ---------------------------------------------------------------------------

export async function saveTopic(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z
    .object({
      id: optionalUuid,
      course_id: uuid,
      spec_ref: z.string().trim().min(1, "Enter the specification reference.").max(30),
      title: z.string().trim().min(1, "Enter a plain-English title.").max(160),
      sort_order: z.coerce.number().int().default(0),
      status: z.enum(["draft", "in_review", "live", "retired"]).default("draft"),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...row } = parsed.data;
  const tiers = formData.getAll("tiers").map(String);

  if (id) {
    const { error } = await supabase.from("topics").update({ ...row, tiers }).eq("id", id);
    if (error) return { error: dbError(error) };
    revalidatePath(`/admin/topics/${id}`);
    return { message: "Topic saved." };
  }
  // stage_code is overwritten from the course by a trigger
  const { data, error } = await supabase
    .from("topics")
    .insert({ ...row, tiers, stage_code: "gcse" })
    .select("id")
    .single();
  if (error) return { error: dbError(error) };
  redirect(`/admin/topics/${data.id}`);
}

export async function addPrerequisite(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const topic_id = String(formData.get("topic_id"));
  const prerequisite_id = String(formData.get("prerequisite_id"));
  if (!prerequisite_id) return { error: "Pick a topic." };
  const { error } = await supabase.from("topic_prerequisites").insert({ topic_id, prerequisite_id });
  if (error) return { error: dbError(error) };
  revalidatePath(`/admin/topics/${topic_id}`);
  return undefined;
}

export async function removePrerequisite(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const topic_id = String(formData.get("topic_id"));
  const { error } = await supabase
    .from("topic_prerequisites")
    .delete()
    .eq("topic_id", topic_id)
    .eq("prerequisite_id", String(formData.get("prerequisite_id")));
  if (error) return { error: dbError(error) };
  revalidatePath(`/admin/topics/${topic_id}`);
  return undefined;
}

// ---------------------------------------------------------------------------
// Explanations, worked examples, common mistakes
// ---------------------------------------------------------------------------

export async function saveContentItem(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z
    .object({
      id: optionalUuid,
      topic_id: uuid,
      kind: z.enum(["explanation_first", "explanation_revision", "worked_example", "common_mistake"]),
      title: z.string().trim().max(160).optional(),
      body: z.string().trim().min(1, "Write the content."),
      correction: z.string().trim().optional(),
      sort_order: z.coerce.number().int().default(0),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...d } = parsed.data;
  if (d.kind === "common_mistake" && !d.correction) return { error: "Say how to put the mistake right." };
  const row = { ...d, title: d.title || null, correction: d.kind === "common_mistake" ? d.correction : null };

  if (id) {
    const { error } = await supabase.from("content_items").update(row).eq("id", id);
    if (error) return { error: dbError(error) };
    revalidatePath(`/admin/content/${id}`);
    return { message: "Saved. Any change means it needs checking again before it goes live." };
  }
  const { data, error } = await supabase
    .from("content_items")
    .insert({ ...row, stage_code: "gcse" })
    .select("id")
    .single();
  if (error) return { error: dbError(error) };
  redirect(`/admin/content/${data.id}`);
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

// One mark per line, e.g. "M1: correct method for the common denominator".
function parseMarkScheme(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([A-Z]{1,2}\d)\s*[:\-–]\s*(.+)$/);
      return m ? { code: m[1], text: m[2] } : { code: "", text: line };
    });
}

export async function saveQuestion(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z
    .object({
      id: optionalUuid,
      topic_id: uuid,
      tier: z.string().optional(),
      difficulty: z.enum(["easy", "medium", "exam"]),
      body: z.string().trim().min(1, "Write the question."),
      answer: z.string().trim().min(1, "Give the final answer."),
      solution: z.string().trim().min(1, "Write the full worked solution."),
      hint1: z.string().trim().optional(),
      hint2: z.string().trim().optional(),
      marks: z.coerce.number().int().min(1, "Marks must be at least 1.").max(20),
      mark_scheme: z.string().optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, hint1, hint2, mark_scheme, ...d } = parsed.data;
  if (hint2 && !hint1) return { error: "Fill in the first hint before the second." };
  const row = {
    ...d,
    tier: d.tier || null,
    hints: [hint1, hint2].filter((h): h is string => Boolean(h)),
    mark_scheme: parseMarkScheme(mark_scheme ?? ""),
  };

  if (id) {
    const { error } = await supabase.from("questions").update(row).eq("id", id);
    if (error) return { error: dbError(error) };
    revalidatePath(`/admin/questions/${id}`);
    return { message: "Saved. Any change means it needs checking again before it goes live." };
  }
  const { data, error } = await supabase
    .from("questions")
    .insert({ ...row, stage_code: "gcse" })
    .select("id")
    .single();
  if (error) return { error: dbError(error) };
  redirect(`/admin/questions/${data.id}`);
}

// ---------------------------------------------------------------------------
// Review workflow. The database enforces who may do what; this only asks.
// ---------------------------------------------------------------------------

const MESSAGES: Record<string, string> = {
  in_review: "Sent for a second teacher to check.",
  live: "Approved. It's live and the tutor can use it.",
  draft: "Moved back to draft.",
  retired: "Retired. The tutor will no longer use it.",
};

export async function setContentStatus(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z
    .object({
      table: z.enum(["content_items", "questions"]),
      id: uuid,
      status: z.enum(["draft", "in_review", "live", "retired"]),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Something went wrong." };
  const { table, id, status } = parsed.data;
  const { error } = await supabase.from(table).update({ status }).eq("id", id);
  if (error) return { error: dbError(error) };
  revalidatePath(`/admin/${table === "questions" ? "questions" : "content"}/${id}`);
  revalidatePath("/admin/review");
  return { message: MESSAGES[status] };
}
