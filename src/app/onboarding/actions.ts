"use server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { createAdultAccount as createAdult, createParentAccount as createParent } from "@/lib/services/accounts";

export async function createParentAccount(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user, role } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect("/parent");
  const res = await createParent(supabase, Object.fromEntries(formData));
  if (!res.ok) return { error: res.error };
  redirect("/parent/children/new");
}

export async function createAdultAccount(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user, role } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect("/learn");
  const res = await createAdult(supabase, user.id, Object.fromEntries(formData));
  if (!res.ok) return { error: res.error };
  redirect("/learn");
}
