"use server";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form";
import { checkLearnerPin } from "@/lib/services/learner-login";
import { createClient } from "@/lib/supabase/server";

export async function studentLogIn(_: FormState, formData: FormData): Promise<FormState> {
  const checked = await checkLearnerPin(Object.fromEntries(formData));
  if (!checked.ok) return { error: checked.error };

  // Redeem the one-time token here so the session cookie is set.
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: checked.tokenHash, type: "email" });
  if (error) return { error: "Something went wrong. Please try again." };

  // One device at a time: end the child's sessions everywhere else.
  await supabase.auth.signOut({ scope: "others" });
  await supabase.rpc("log_audit", { p_action: "student_login", p_table: "learners", p_row_id: checked.learnerId });
  redirect("/learn");
}
