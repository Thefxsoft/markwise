"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession, homeFor } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function logIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "That email and password don't match an account." };

  const { role } = await getSession();
  redirect(homeFor(role));
}
