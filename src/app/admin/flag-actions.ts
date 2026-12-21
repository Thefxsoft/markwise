"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError } from "@/lib/admin/errors";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { notifyParentOfFlag } from "@/lib/safety/notify";
import { createAdminClient } from "@/lib/supabase/admin";

const Update = z.object({
  id: z.string().uuid(),
  status: z.enum(["open", "in_review", "resolved", "dismissed"]),
  notes: z.string().trim().max(4000).optional(),
  about_home: z.string().optional(),
});

// Changes the flag through the admin's own session, so RLS and the audit log
// record who did it. Closing needs a note (enforced in the database).
export async function updateFlag(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireRole("admin");
  const parsed = Update.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "That didn't look right. Please try again." };
  const { id, status, notes, about_home } = parsed.data;
  const { data: flag } = await supabase.from("flags").select("kind").eq("id", id).maybeSingle();
  if (!flag) return { error: "Flag not found." };
  const { error } = await supabase
    .from("flags")
    .update({
      status,
      notes: notes ?? null,
      reviewer_id: user.id,
      // For safeguarding, the reviewer records whether the concern involves home.
      ...(flag.kind === "safeguarding" ? { notify_parent: about_home !== "on" } : {}),
    })
    .eq("id", id);
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/flags");
  revalidatePath(`/admin/flags/${id}`);
  return { message: "Saved." };
}

export async function emailParent(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const { data: flag } = await supabase.from("flags").select("kind, notify_parent, reviewed_at").eq("id", id).maybeSingle();
  if (!flag || flag.kind !== "safeguarding") return { error: "Flag not found." };
  if (!flag.reviewed_at) return { error: "Close the review first, with a note." };
  if (!flag.notify_parent) return { error: "This concern is marked as involving home, so the parent is not emailed." };
  try {
    const sent = await notifyParentOfFlag(createAdminClient(), id);
    if (!sent) return { error: "The parent was already told, or email isn't set up yet." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "The email didn't send." };
  }
  await supabase.rpc("log_audit", { p_action: "safeguarding_parent_emailed", p_table: "flags", p_row_id: id });
  revalidatePath(`/admin/flags/${id}`);
  return { message: "The parent has been emailed." };
}
