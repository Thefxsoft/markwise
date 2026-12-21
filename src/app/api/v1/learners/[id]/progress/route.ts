import { ApiError, route } from "@/lib/api/session";
import { getProgress } from "@/lib/services/progress";

// Progress across the whole specification, topic by topic.
export const GET = route<RouteContext<"/api/v1/learners/[id]/progress">>(["parent", "adult", "student"], async ({ supabase }, _r, ctx) => {
  const { id } = await ctx.params;
  const p = await getProgress(supabase, id);
  if (!p) throw new ApiError(404, "Learner not found.");
  return p;
});
