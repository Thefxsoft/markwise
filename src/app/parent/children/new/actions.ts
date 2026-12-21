"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { coursesForStage, loadCatalogue, yearsFor } from "@/lib/catalogue";
import type { FormState } from "@/lib/form";
import { hashPin, isWeakPin, learnerEmail, PIN_PATTERN, USERNAME_PATTERN } from "@/lib/learner-login";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z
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

export async function addChild(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireRole("parent");

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  // Everything offered must be live and fit together.
  const { stages, courses } = await loadCatalogue(supabase);
  const stage = stages.find((s) => s.code === d.stage_code && s.account_model === "parent_holds");
  if (!stage) return { error: "Pick a stage from the list." };
  if (!yearsFor(stage).includes(d.year_group)) return { error: `${stage.name} covers Years ${stage.min_year} to ${stage.max_year}.` };
  const course = coursesForStage(stage, courses).find((c) => c.id === d.course_id);
  if (!course) return { error: "Pick a subject from the list." };
  if (course.tiers.length && !course.tiers.includes(d.tier ?? "")) return { error: "Pick a tier." };

  const admin = createAdminClient();

  const { data: taken } = await admin.from("learners").select("id").eq("username", d.username).maybeSingle();
  if (taken) return { error: "That username is taken. Try adding a number." };

  // 1. The learner row (the database checks the 4-child limit and year range).
  const { data: learner, error: learnerError } = await admin
    .from("learners")
    .insert({
      account_id: user.id,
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
    if (msg.includes("at most 4")) return { error: "You can add up to 4 children." };
    if (learnerError?.code === "23505") return { error: "That username is taken. Try adding a number." };
    return { error: "We couldn't add your child. Please try again." };
  }

  // 2. A login for the child, and 3. their course.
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
    return { error: "We couldn't add your child. Please try again." };
  }

  redirect("/parent?added=1");
}
