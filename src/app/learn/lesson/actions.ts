"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { createAdminClient } from "@/lib/supabase/admin";
import { LessonError, startTextLesson, takeTurn, type TurnResult } from "@/lib/tutor/lesson";

export async function startLesson(): Promise<FormState> {
  const { user } = await requireRole("student", "adult");
  let lessonId: string;
  try {
    ({ lessonId } = await startTextLesson(user.id));
  } catch (e) {
    if (e instanceof LessonError) return { error: e.message };
    console.error("startLesson failed", e);
    return { error: "The tutor isn't available right now. Please try again in a minute." };
  }
  redirect(`/learn/lesson/${lessonId}`);
}

export type SendResult = ({ ok: true } & TurnResult) | { ok: false; error: string };

export async function sendMessage(lessonId: string, text: string): Promise<SendResult> {
  const { user } = await requireRole("student", "adult");
  try {
    return { ok: true, ...(await takeTurn(user.id, lessonId, text)) };
  } catch (e) {
    if (e instanceof LessonError) return { ok: false, error: e.message };
    console.error("sendMessage failed", e);
    return { ok: false, error: "The tutor didn't answer. Please send that again." };
  }
}

// Report-a-mistake button. Goes to the admin review queue.
export async function reportMistake(lessonId: string, note: string): Promise<{ ok: boolean }> {
  const { supabase, user } = await requireRole("student", "adult");
  const { data: me } = await supabase.from("learners").select("id").eq("auth_user_id", user.id).single();
  if (!me) return { ok: false };
  const { error } = await supabase.from("flags").insert({
    kind: "mistake",
    raised_by: "learner",
    learner_id: me.id,
    lesson_id: lessonId,
    reason: note.trim().slice(0, 1000) || "Reported from the lesson screen",
  });
  return { ok: !error };
}

export async function endLesson(lessonId: string): Promise<void> {
  const { user } = await requireRole("student", "adult");
  const admin = createAdminClient();
  const { data: me } = await admin.from("learners").select("id").eq("auth_user_id", user.id).single();
  if (me) {
    await admin
      .from("lessons")
      .update({ status: "completed", ended_at: new Date().toISOString() })
      .eq("id", lessonId)
      .eq("learner_id", me.id)
      .eq("status", "in_progress");
  }
  redirect("/learn");
}
