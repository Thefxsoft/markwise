import { route } from "@/lib/api/session";
import { getBilling } from "@/lib/billing/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Who is signed in, and what the app's home screen needs.
export const GET = route("any", async ({ supabase, user, role }) => {
  if (role === "parent") {
    const [{ data: account }, { data: children }] = await Promise.all([
      supabase.from("accounts").select("display_name").eq("id", user.id).single(),
      supabase
        .from("learners")
        .select("id, first_name, username, stage_code, year_group, enrolments(id, tier, target_grade, courses(name))")
        .is("deleted_at", null)
        .order("created_at"),
    ]);
    return { role, accountId: user.id, name: account?.display_name ?? null, children: children ?? [], billing: await getBilling(createAdminClient(), user.id) };
  }

  if (role === "student" || role === "adult") {
    const [{ data: me }, { data: open }] = await Promise.all([
      supabase
        .from("learners")
        .select(
          "id, first_name, stage_code, year_group, tutor_character, tutor_voice, tutor_name, tutor_characters(look), stages(break_after_minutes), enrolments(id, is_active, tier, courses(name), diagnostics(status))",
        )
        .eq("auth_user_id", user.id)
        .single(),
      supabase.from("lessons").select("id").eq("status", "in_progress").maybeSingle(),
    ]);
    const { data: next } = await supabase
      .from("lessons")
      .select("id, scheduled_for, duration_minutes")
      .eq("status", "scheduled")
      .gt("scheduled_for", new Date(Date.now() - 30 * 60_000).toISOString())
      .order("scheduled_for")
      .limit(1)
      .maybeSingle();
    // A child sees only whether lessons are on and voice minutes left, never billing details.
    const { data: acct } = await supabase.from("learners").select("account_id").eq("auth_user_id", user.id).single();
    const billing = acct ? await getBilling(createAdminClient(), acct.account_id) : null;
    const enrolments = ((me?.enrolments ?? []) as unknown as {
      id: string;
      is_active: boolean;
      tier: string | null;
      courses: { name: string } | null;
      diagnostics: { status: string }[] | { status: string } | null;
    }[]).map((e) => ({
      id: e.id,
      active: e.is_active,
      tier: e.tier,
      course: e.courses?.name ?? null,
      quizDone: [e.diagnostics].flat().some((d) => d?.status === "completed"),
    }));
    return {
      role,
      learner: me && {
        id: me.id,
        firstName: me.first_name,
        stage: me.stage_code,
        yearGroup: me.year_group,
        tutor: me.tutor_character
          ? {
              character: me.tutor_character,
              voice: me.tutor_voice,
              name: me.tutor_name,
              look: (me.tutor_characters as unknown as { look: unknown } | null)?.look ?? null,
            }
          : null,
      },
      enrolments,
      needsTutor: !me?.tutor_character,
      needsQuiz: enrolments.filter((e) => e.active).some((e) => !e.quizDone),
      openLessonId: open?.id ?? null,
      nextLesson: next ? { id: next.id, startsAt: next.scheduled_for, minutes: next.duration_minutes } : null,
      // Adults manage their own schedule.
      canEditSchedule: role === "adult",
      // Break prompt after this many minutes of continuous use (from the stage).
      breakAfterMinutes: (me?.stages as unknown as { break_after_minutes: number } | null)?.break_after_minutes ?? 45,
      lessonsOn: !billing || !billing.enforced || billing.hasAccess,
      voiceMinutesLeft: billing ? (billing.enforced ? billing.voice.leftMinutes : null) : null,
      ...(role === "adult" && billing ? { billing, accountId: user.id } : {}),
    };
  }

  return { role };
});
