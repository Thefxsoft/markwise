"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { coursesForStage, loadCatalogue } from "@/lib/catalogue";
import { LEGAL_VERSION } from "@/lib/env";
import type { FormState } from "@/lib/form";

const firstName = z.string().trim().min(1, "Enter your first name.").max(40);

export async function createParentAccount(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      first_name: firstName,
      guardian: z.literal("on", { error: "Please confirm you are the parent or legal guardian and 18 or over." }),
      terms: z.literal("on", { error: "Please accept the terms and privacy notice." }),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { supabase, user, role } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect("/parent");

  const { error } = await supabase.rpc("create_account", {
    p_kind: "parent",
    p_first_name: parsed.data.first_name,
    p_legal_version: LEGAL_VERSION,
  });
  if (error) return { error: "We couldn't create your account. Please try again." };
  redirect("/parent/children/new");
}

export async function createAdultAccount(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      first_name: firstName,
      adult: z.literal("on", { error: "Please confirm you are 18 or over." }),
      terms: z.literal("on", { error: "Please accept the terms and privacy notice." }),
      course_id: z.string().uuid("Pick a course."),
      tier: z.string().optional(),
      current_grade: z.string().optional(),
      target_grade: z.string().optional(),
      goal: z.string().trim().max(200).optional(),
      lesson_minutes: z.coerce.number().int().min(10).max(90),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const { supabase, user, role } = await getSession();
  if (!user) redirect("/login");
  if (role !== "none") redirect("/learn");

  const { stages, courses } = await loadCatalogue(supabase);
  const stage = stages.find((s) => s.account_model === "self");
  if (!stage) return { error: "Lessons for adult learners aren't open yet." };
  const course = coursesForStage(stage, courses).find((c) => c.id === d.course_id);
  if (!course) return { error: "Pick a course from the list." };

  const { error } = await supabase.rpc("create_account", {
    p_kind: "adult",
    p_first_name: d.first_name,
    p_legal_version: LEGAL_VERSION,
  });
  if (error) return { error: "We couldn't create your account. Please try again." };

  const { data: learner } = await supabase
    .from("learners")
    .update({ lesson_minutes: d.lesson_minutes })
    .eq("auth_user_id", user.id)
    .select("id")
    .single();
  const { error: enrolError } = await supabase.from("enrolments").insert({
    learner_id: learner?.id,
    course_id: course.id,
    tier: d.tier || null,
    current_grade: d.current_grade || null,
    target_grade: d.target_grade || null,
    goal: d.goal || null,
  });
  if (enrolError) return { error: "Your account is set up, but we couldn't save your course. Please try again from your dashboard." };
  redirect("/learn");
}
