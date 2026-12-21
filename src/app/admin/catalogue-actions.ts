"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError } from "@/lib/admin/errors";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";

const code = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]+$/, "Codes use lower-case letters, numbers and underscores only.");
const list = (s: string | undefined) =>
  (s ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const optionalInt = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().nullable());

export async function addSubject(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z.object({ code, name: z.string().trim().min(1, "Enter a name.") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("subjects").insert(parsed.data);
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/catalogue");
  return { message: `Added ${parsed.data.name}.` };
}

export async function addExamBoard(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z.object({ code, name: z.string().trim().min(1, "Enter a name.") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("exam_boards").insert(parsed.data);
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/catalogue");
  return { message: `Added ${parsed.data.name}.` };
}

export async function addCourse(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter a course name."),
      stage_code: z.string().min(1),
      subject_id: z.string().uuid("Pick a subject."),
      exam_board_id: z.string().optional(),
      tiers: z.string().optional(),
      grades: z.string().optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const { error } = await supabase.from("courses").insert({
    name: d.name,
    stage_code: d.stage_code,
    subject_id: d.subject_id,
    exam_board_id: d.exam_board_id || null,
    tiers: list(d.tiers).map((t) => t.toLowerCase()),
    grades: list(d.grades),
  });
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/catalogue");
  return { message: `Added ${d.name}. It stays hidden from families until you switch it on.` };
}

export async function setCourseLive(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const id = String(formData.get("id"));
  const live = formData.get("live") === "true";
  const { error } = await supabase.from("courses").update({ is_live: live }).eq("id", id);
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/catalogue");
  return { message: live ? "Course switched on." : "Course switched off." };
}

export async function updateStage(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const parsed = z
    .object({
      code: z.string().min(1),
      name: z.string().trim().min(1),
      lesson_minutes: optionalInt,
      max_turn_seconds: z.coerce.number().int().min(5).max(60),
      break_after_minutes: z.coerce.number().int().min(10).max(120),
      tutor_style: z.string().trim().min(1, "Describe the tutor style."),
      is_live: z.enum(["true", "false"]),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { code: stageCode, is_live, ...rest } = parsed.data;
  const { error } = await supabase
    .from("stages")
    .update({ ...rest, is_live: is_live === "true" })
    .eq("code", stageCode);
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/catalogue");
  return { message: `Saved ${parsed.data.name}.` };
}
