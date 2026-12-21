import { ApiError, jsonBody, route } from "@/lib/api/session";

// Report-a-mistake button: { note? }. Goes to the admin review queue.
export const POST = route<RouteContext<"/api/v1/lessons/[id]/report">>(["student", "adult", "parent"], async ({ supabase, user, role }, request, ctx) => {
  const { id } = await ctx.params;
  const { note } = await jsonBody(request);
  const { data: lesson } = await supabase.from("lessons").select("id, learner_id").eq("id", id).maybeSingle();
  if (!lesson) throw new ApiError(404, "Lesson not found.");
  const { error } = await supabase.from("flags").insert({
    kind: "mistake",
    raised_by: role === "parent" ? "parent" : "learner",
    learner_id: lesson.learner_id,
    lesson_id: id,
    reason: (typeof note === "string" ? note.trim().slice(0, 1000) : "") || "Reported from the lesson screen",
  });
  if (error) throw new ApiError(400, "That didn't send. Please try again.");
  void user;
  return { ok: true };
});
