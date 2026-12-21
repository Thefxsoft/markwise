import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { LessonRoom } from "./lesson-room";

export const metadata = { title: "Lesson · Markwise" };

export default async function LessonPage({ params }: PageProps<"/learn/lesson/[id]">) {
  const { id } = await params;
  const { supabase } = await requireRole("student", "adult");
  const [{ data: lesson }, { data: turns }] = await Promise.all([
    supabase.from("lessons").select("id, status").eq("id", id).maybeSingle(),
    supabase.from("lesson_turns").select("seq, speaker, text").eq("lesson_id", id).order("seq"),
  ]);
  if (!lesson) notFound();

  return (
    <LessonRoom
      lessonId={lesson.id}
      initialEnded={lesson.status !== "in_progress"}
      initialTurns={(turns ?? []).filter((t) => t.speaker !== "system" || lesson.status === "stopped").map((t) => ({ speaker: t.speaker, text: t.text }))}
    />
  );
}
