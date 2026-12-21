import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const KIND_LABEL: Record<string, string> = {
  explanation_first: "Explanation (first time)",
  explanation_revision: "Explanation (revision)",
  worked_example: "Worked example",
  common_mistake: "Common mistake",
};

export const DIFFICULTY_LABEL: Record<string, string> = { easy: "Easy", medium: "Medium", exam: "Exam level" };

// What the brief asks for on every topic.
export const TARGETS = { workedExamples: 2, questions: 15 };

export async function adminNames(supabase: SupabaseClient) {
  const { data } = await supabase.from("admins").select("user_id, display_name");
  return new Map((data ?? []).map((a) => [a.user_id as string, (a.display_name as string | null) ?? "Unnamed admin"]));
}
