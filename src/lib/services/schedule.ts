import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { bookUpcoming } from "@/lib/scheduling/scheduler";
import { londonDate, londonToUtc } from "@/lib/scheduling/time";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Result } from "./accounts";

const DEFAULT_ADULT_MINUTES = 30;
const err = (error: string) => ({ ok: false as const, error });

// How long this learner's lessons are: the stage's length, or the adult's choice.
async function lessonLength(supabase: SupabaseClient, learnerId: string) {
  const { data } = await supabase
    .from("learners")
    .select("lesson_minutes, stages(lesson_minutes)")
    .eq("id", learnerId)
    .maybeSingle();
  if (!data) return null;
  const stage = data.stages as unknown as { lesson_minutes: number | null } | null;
  return stage?.lesson_minutes ?? data.lesson_minutes ?? DEFAULT_ADULT_MINUTES;
}

export async function getSchedule(supabase: SupabaseClient, learnerId: string) {
  const [{ data: slots }, minutes, { data: upcoming }] = await Promise.all([
    supabase.from("schedules").select("day_of_week, start_time").eq("learner_id", learnerId).eq("is_active", true).order("day_of_week"),
    lessonLength(supabase, learnerId),
    supabase
      .from("lessons")
      .select("id, scheduled_for, duration_minutes, status")
      .eq("learner_id", learnerId)
      .in("status", ["scheduled", "missed"])
      .gte("scheduled_for", new Date(Date.now() - 7 * 86_400_000).toISOString())
      .order("scheduled_for")
      .limit(20),
  ]);
  return {
    lessonMinutes: minutes,
    slots: (slots ?? []).map((s) => ({ dayOfWeek: s.day_of_week as number, startTime: (s.start_time as string).slice(0, 5) })),
    upcoming: upcoming ?? [],
  };
}

const slotsSchema = z
  .array(z.object({ dayOfWeek: z.number().int().min(0).max(6), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }))
  .min(1, "Pick at least one lesson a week.")
  .max(7)
  .refine((s) => new Set(s.map((x) => x.dayOfWeek)).size === s.length, { message: "One lesson a day at most." });

// Replaces the weekly schedule. Row-level security means only the account
// holder (parent, or the adult learner) can do this. Future bookings are
// redone to match.
export async function setSchedule(supabase: SupabaseClient, learnerId: string, input: unknown): Promise<Result> {
  const parsed = slotsSchema.safeParse((input as { slots?: unknown } | null)?.slots);
  if (!parsed.success) return err(parsed.error.issues[0].message);
  const minutes = await lessonLength(supabase, learnerId);
  if (!minutes) return err("Learner not found.");

  const { data: owned } = await supabase.rpc("owns_learner", { p_learner_id: learnerId });
  if (!owned) return err("Only the account holder can change the schedule.");

  const { error: delErr } = await supabase.from("schedules").delete().eq("learner_id", learnerId);
  if (delErr) return err("That didn't save. Please try again.");
  const { error } = await supabase.from("schedules").insert(
    parsed.data.map((s) => ({ learner_id: learnerId, day_of_week: s.dayOfWeek, start_time: s.startTime, duration_minutes: minutes })),
  );
  if (error) {
    return err(error.message.includes("schedule_daytime_only") ? "Lessons must start after 6am and finish by 10pm." : "That didn't save. Please try again.");
  }

  const admin = createAdminClient();
  await admin
    .from("lessons")
    .update({ status: "cancelled" })
    .eq("learner_id", learnerId)
    .eq("status", "scheduled")
    .gt("scheduled_for", new Date().toISOString());
  await bookUpcoming(admin, new Date(), learnerId);
  return { ok: true };
}

// Moves a missed lesson once, to a later time in the same week. The database
// enforces the rules; this turns its messages into friendly ones.
export async function moveMissedLesson(
  supabase: SupabaseClient,
  lessonId: string,
  input: unknown,
): Promise<Result<{ lessonId: string }>> {
  const parsed = z
    .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })
    .safeParse(input);
  if (!parsed.success) return err("Pick a day and time.");

  const { data: orig } = await supabase
    .from("lessons")
    .select("id, learner_id, enrolment_id, stage_code, status, duration_minutes")
    .eq("id", lessonId)
    .maybeSingle();
  if (!orig) return err("Lesson not found.");
  const { data: owned } = await supabase.rpc("owns_learner", { p_learner_id: orig.learner_id });
  if (!owned) return err("Only the account holder can move a lesson.");

  const startsAt = londonToUtc(parsed.data.date, parsed.data.startTime);
  if (londonDate(startsAt).date !== parsed.data.date) return err("Pick a valid time.");

  const admin = createAdminClient();
  const { data: moved, error } = await admin
    .from("lessons")
    .insert({
      learner_id: orig.learner_id,
      enrolment_id: orig.enrolment_id,
      stage_code: orig.stage_code,
      status: "scheduled",
      scheduled_for: startsAt.toISOString(),
      duration_minutes: orig.duration_minutes,
      rescheduled_from: orig.id,
    })
    .select("id")
    .single();
  if (error || !moved) return err(error?.code === "P0001" ? `${error.message}.` : "That didn't save. Please try again.");
  await admin.from("lessons").update({ status: "rescheduled" }).eq("id", orig.id);
  return { ok: true, lessonId: moved.id };
}

export async function registerPushToken(supabase: SupabaseClient, userId: string, input: unknown): Promise<Result> {
  const parsed = z
    .object({ token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]{1,180}\]$/, "Not a valid notification token."), platform: z.enum(["ios", "android"]) })
    .safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0].message);
  // A phone that changed hands (say, parent signs out and child signs in)
  // moves to the new user.
  const admin = createAdminClient();
  await admin.from("push_tokens").delete().eq("token", parsed.data.token).neq("user_id", userId);
  const { error } = await supabase
    .from("push_tokens")
    .upsert({ user_id: userId, token: parsed.data.token, platform: parsed.data.platform, last_seen_at: new Date().toISOString() }, { onConflict: "token" });
  return error ? err("Couldn't turn on notifications. Please try again.") : { ok: true };
}

export async function forgetPushToken(supabase: SupabaseClient, token: string) {
  await supabase.from("push_tokens").delete().eq("token", token);
}
