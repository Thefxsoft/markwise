"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";

export async function saveTutor(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireRole("student", "adult");
  const parsed = z
    .object({ tutor_character: z.string().min(1, "Pick a tutor."), tutor_voice: z.string().min(1, "Pick a voice."), tutor_name: z.string().min(1, "Pick a name.") })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  // The database checks each choice is allowed for this learner's stage.
  const { error } = await supabase.from("learners").update(parsed.data).eq("auth_user_id", user.id);
  if (error) return { error: error.code === "P0001" ? error.message : "That didn't save. Please try again." };
  redirect("/learn");
}
