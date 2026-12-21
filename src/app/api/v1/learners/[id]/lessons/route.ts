import { route } from "@/lib/api/session";
import { listLessons } from "@/lib/services/progress";

// Lesson history, newest first. ?before=<ISO time> pages back. The transcript
// of one lesson is GET /api/v1/lessons/[id].
export const GET = route<RouteContext<"/api/v1/learners/[id]/lessons">>(["parent", "adult", "student"], async ({ supabase }, request, ctx) => {
  const { id } = await ctx.params;
  const before = new URL(request.url).searchParams.get("before") ?? undefined;
  return { lessons: await listLessons(supabase, id, before) };
});
