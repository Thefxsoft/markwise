"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { addChild as addChildService } from "@/lib/services/accounts";

export async function addChild(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireRole("parent");
  const res = await addChildService(supabase, user.id, Object.fromEntries(formData));
  if (!res.ok) return { error: res.error };
  redirect("/parent?added=1");
}
