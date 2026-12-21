import { ApiError, route } from "@/lib/api/session";

// The lesson, its transcript so far, and the wrap-up once it has ended.
// Readable by the learner and, for a child, their parent.
export const GET = route<RouteContext<"/api/v1/lessons/[id]">>(["student", "adult", "parent"], async ({ supabase }, _r, ctx) => {
  const { id } = await ctx.params;
  const [{ data: lesson }, { data: turns }] = await Promise.all([
    supabase.from("lessons").select("id, status, started_at, ended_at, summary, confidence, mode").eq("id", id).maybeSingle(),
    supabase.from("lesson_turns").select("seq, speaker, text, created_at").eq("lesson_id", id).order("seq"),
  ]);
  if (!lesson) throw new ApiError(404, "Lesson not found.");
  return {
    lesson,
    // System turns (the safeguarding script) only show once a lesson has stopped.
    turns: (turns ?? []).filter((t) => t.speaker !== "system" || lesson.status === "stopped"),
  };
});
