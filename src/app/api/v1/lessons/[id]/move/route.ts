import { ApiError, jsonBody, route } from "@/lib/api/session";
import { moveMissedLesson } from "@/lib/services/schedule";

// Move a missed lesson once, within the same week: { date: "YYYY-MM-DD", startTime: "HH:MM" } (UK time).
export const POST = route<RouteContext<"/api/v1/lessons/[id]/move">>(["parent", "adult"], async ({ supabase }, request, ctx) => {
  const { id } = await ctx.params;
  const res = await moveMissedLesson(supabase, id, await jsonBody(request));
  if (!res.ok) throw new ApiError(400, res.error);
  return { ok: true, lessonId: res.lessonId };
});
