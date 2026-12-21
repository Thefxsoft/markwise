import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { coursesForStage, loadCatalogue, yearsFor } from "@/lib/catalogue";
import { LEGAL_VERSION } from "@/lib/env";
import { hashPin, isWeakPin, learnerEmail, PIN_PATTERN, USERNAME_PATTERN } from "@/lib/learner-login";
import { createAdminClient } from "@/lib/supabase/admin";

// Account set-up shared by the website's forms and the apps' API. Input is a
// plain object: form fields from the website, JSON from the apps.

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const err = (error: string) => ({ ok: false as const, error });

// A ticked checkbox: "on" from a web form, true from the app.
const ticked = (error: string) => z.union([z.literal("on"), z.literal(true)], { error });
const firstName = z.string().trim().min(1, "Enter your first name.").max(40);

export async function createParentAccount(supabase: SupabaseClient, input: unknown): Promise<Result> {
  const parsed = z
    .object({
      first_name: firstName,
      guardian: ticked("Please confirm you are the parent or legal guardian and 18 or over."),
      terms: ticked("Please accept the terms and privacy notice."),
    })
    .safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0].message);
  const { error } = await supabase.rpc("create_account", {
    p_kind: "parent",
    p_first_name: parsed.data.first_name,
    p_legal_version: LEGAL_VERSION,
  });
  return error ? err("We couldn't create your account. Please try again.") : { ok: true };
}

export async function createAdultAccount(supabase: SupabaseClient, userId: string, input: unknown): Promise<Result> {
  const parsed = z
    .object({
      first_name: firstName,
      adult: ticked("Please confirm you are 18 or over."),
      terms: ticked("Please accept the terms and privacy notice."),
      course_id: z.string().uuid("Pick a course."),
      tier: z.string().optional(),
      current_grade: z.string().optional(),
      target_grade: z.string().optional(),
      goal: z.string().trim().max(200).optional(),
      lesson_minutes: z.coerce.number().int().min(10).max(90),
    })
    .safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0].message);
  const d = parsed.data;

  const { stages, courses } = await loadCatalogue(supabase);
  const stage = stages.find((s) => s.account_model === "self");
  if (!stage) return err("Lessons for adult learners aren't open yet.");
  const course = coursesForStage(stage, courses).find((c) => c.id === d.course_id);
  if (!course) return err("Pick a course from the list.");

  const { error } = await supabase.rpc("create_account", {
    p_kind: "adult",
    p_first_name: d.first_name,
    p_legal_version: LEGAL_VERSION,
  });
  if (error) return err("We couldn't create your account. Please try again.");

  const { data: learner } = await supabase
    .from("learners")
    .update({ lesson_minutes: d.lesson_minutes })
    .eq("auth_user_id", userId)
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
  if (enrolError) return err("Your account is set up, but we couldn't save your course. Please try again from your dashboard.");
  return { ok: true };
}

const childSchema = z
  .object({
    first_name: z.string().trim().min(1, "Enter your child's first name.").max(40),
    stage_code: z.string().min(1),
    year_group: z.coerce.number().int(),
    course_id: z.string().uuid("Pick a subject."),
    tier: z.string().optional(),
    current_grade: z.string().optional(),
    target_grade: z.string().optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(USERNAME_PATTERN, "Usernames are 3 to 24 letters, numbers, dots, dashes or underscores."),
    pin: z.string().regex(PIN_PATTERN, "The PIN must be 6 digits."),
    pin_confirm: z.string(),
  })
  .refine((d) => d.pin === d.pin_confirm, { message: "The two PINs don't match." })
  .refine((d) => !isWeakPin(d.pin), { message: "That PIN is too easy to guess. Try a less obvious one." });

// Adds a child under the parent's account: learner row, a login for the child
// and their course. Rolled back if any part fails.
export async function addChild(supabase: SupabaseClient, parentId: string, input: unknown): Promise<Result<{ learnerId: string }>> {
  const parsed = childSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0].message);
  const d = parsed.data;

  const { stages, courses } = await loadCatalogue(supabase);
  const stage = stages.find((s) => s.code === d.stage_code && s.account_model === "parent_holds");
  if (!stage) return err("Pick a stage from the list.");
  if (!yearsFor(stage).includes(d.year_group)) return err(`${stage.name} covers Years ${stage.min_year} to ${stage.max_year}.`);
  const course = coursesForStage(stage, courses).find((c) => c.id === d.course_id);
  if (!course) return err("Pick a subject from the list.");
  if (course.tiers.length && !course.tiers.includes(d.tier ?? "")) return err("Pick a tier.");

  const admin = createAdminClient();
  const { data: taken } = await admin.from("learners").select("id").eq("username", d.username).maybeSingle();
  if (taken) return err("That username is taken. Try adding a number.");

  const { data: learner, error: learnerError } = await admin
    .from("learners")
    .insert({
      account_id: parentId,
      first_name: d.first_name,
      stage_code: stage.code,
      year_group: d.year_group,
      username: d.username,
      pin_hash: await hashPin(d.pin),
    })
    .select("id")
    .single();
  if (learnerError || !learner) {
    const msg = learnerError?.message ?? "";
    if (msg.includes("at most 4")) return err("You can add up to 4 children.");
    if (learnerError?.code === "23505") return err("That username is taken. Try adding a number.");
    return err("We couldn't add your child. Please try again.");
  }

  const { data: authUser, error: authError } = await admin.auth.admin.createUser({
    email: learnerEmail(learner.id),
    email_confirm: true,
    password: crypto.randomUUID() + crypto.randomUUID(),
    app_metadata: { markwise_role: "student", learner_id: learner.id },
  });
  const { error: linkError } = authUser?.user
    ? await admin.from("learners").update({ auth_user_id: authUser.user.id }).eq("id", learner.id)
    : { error: authError };
  const { error: enrolError } = linkError
    ? { error: linkError }
    : await supabase.from("enrolments").insert({
        learner_id: learner.id,
        course_id: course.id,
        tier: d.tier || null,
        current_grade: d.current_grade || null,
        target_grade: d.target_grade || null,
      });

  if (authError || linkError || enrolError) {
    await admin.from("learners").delete().eq("id", learner.id);
    if (authUser?.user) await admin.auth.admin.deleteUser(authUser.user.id);
    return err("We couldn't add your child. Please try again.");
  }
  return { ok: true, learnerId: learner.id };
}

export async function saveTutorChoice(supabase: SupabaseClient, userId: string, input: unknown): Promise<Result> {
  const parsed = z
    .object({
      tutor_character: z.string().min(1, "Pick a tutor."),
      tutor_voice: z.string().min(1, "Pick a voice."),
      tutor_name: z.string().min(1, "Pick a name."),
    })
    .safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0].message);
  // The database checks each choice is allowed for this learner's stage.
  const { error } = await supabase.from("learners").update(parsed.data).eq("auth_user_id", userId);
  if (error) return err(error.code === "P0001" ? error.message : "That didn't save. Please try again.");
  return { ok: true };
}
