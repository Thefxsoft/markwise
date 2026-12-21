import { ApiError, route } from "@/lib/api/session";
import { resetLearnerProfile, ServiceError } from "@/lib/services/progress";

// Reset the learner profile. The learner retakes the starting quiz.
export const POST = route<RouteContext<"/api/v1/learners/[id]/reset">>(["parent", "adult"], async ({ supabase }, _r, ctx) => {
  const { id } = await ctx.params;
  try {
    await resetLearnerProfile(supabase, id);
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(404, e.message);
    throw e;
  }
  return { ok: true };
});
