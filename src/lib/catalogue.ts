import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Stage = {
  code: string;
  name: string;
  min_year: number | null;
  max_year: number | null;
  lesson_minutes: number | null;
  account_model: "parent_holds" | "self";
  allowed_course_stages: string[];
  is_live: boolean;
};

export type Course = {
  id: string;
  stage_code: string;
  name: string;
  tiers: string[];
  grades: string[];
};

// Live stages and courses. Everything shown in sign-up comes from here, so a
// new stage or course appears once its rows are marked live.
export async function loadCatalogue(supabase: SupabaseClient) {
  const [{ data: stages }, { data: courses }] = await Promise.all([
    supabase
      .from("stages")
      .select("code, name, min_year, max_year, lesson_minutes, account_model, allowed_course_stages, is_live")
      .eq("is_live", true)
      .order("sort_order"),
    supabase.from("courses").select("id, stage_code, name, tiers, grades").eq("is_live", true).order("name"),
  ]);
  return { stages: (stages ?? []) as Stage[], courses: (courses ?? []) as Course[] };
}

export function coursesForStage(stage: Stage, courses: Course[]) {
  return courses.filter((c) => stage.allowed_course_stages.includes(c.stage_code));
}

export function yearsFor(stage: Stage) {
  if (stage.min_year == null || stage.max_year == null) return [];
  return Array.from({ length: stage.max_year - stage.min_year + 1 }, (_, i) => stage.min_year! + i);
}

export function titleCase(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
