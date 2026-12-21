import { notFound } from "next/navigation";
import type { Look } from "@/components/tutor/avatar";
import { requireRole } from "@/lib/auth";
import { LessonRoom } from "./lesson-room";

export const metadata = { title: "Lesson · Markwise" };

const FALLBACK_LOOK: Look = { shape: "circle", ears: "none", skin: "#4F46E5", accent: "#C7D2FE", eye: "#FFFFFF" };

export default async function LessonPage({ params }: PageProps<"/learn/lesson/[id]">) {
  const { id } = await params;
  const { supabase, user } = await requireRole("student", "adult");
  const [{ data: lesson }, { data: turns }, { data: me }] = await Promise.all([
    supabase.from("lessons").select("id, status, summary, confidence").eq("id", id).maybeSingle(),
    supabase.from("lesson_turns").select("seq, speaker, text").eq("lesson_id", id).order("seq"),
    supabase.from("learners").select("tutor_name, tutor_characters(look)").eq("auth_user_id", user.id).single(),
  ]);
  if (!lesson) notFound();

  return (
    <LessonRoom
      lessonId={lesson.id}
      tutorName={me?.tutor_name ?? "Your tutor"}
      look={(me?.tutor_characters as unknown as { look: Look } | null)?.look ?? FALLBACK_LOOK}
      initialEnded={lesson.status !== "in_progress"}
      summary={lesson.summary}
      confidence={lesson.confidence}
      stopped={lesson.status === "stopped"}
      initialTurns={(turns ?? [])
        .filter((t) => t.speaker !== "system" || lesson.status === "stopped")
        .map((t) => ({ speaker: t.speaker, text: t.text }))}
    />
  );
}
