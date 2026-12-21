"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { saveTutorChoice } from "@/lib/services/accounts";

export async function saveTutor(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireRole("student", "adult");
  const res = await saveTutorChoice(supabase, user.id, Object.fromEntries(formData));
  if (!res.ok) return { error: res.error };
  redirect("/learn");
}
