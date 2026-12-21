import { ApiError, jsonBody, route } from "@/lib/api/session";
import { ServiceError, setNotCovered } from "@/lib/services/progress";

// { notCoveredYet: boolean }: mark a topic as not taught at school yet.
export const PUT = route<RouteContext<"/api/v1/learners/[id]/topics/[topicId]">>(
  ["parent", "adult", "student"],
  async ({ supabase }, request, ctx) => {
    const { id, topicId } = await ctx.params;
    const body = await jsonBody(request);
    if (typeof body.notCoveredYet !== "boolean") throw new ApiError(400, "That request wasn't valid.");
    try {
      await setNotCovered(supabase, id, topicId, body.notCoveredYet);
    } catch (e) {
      if (e instanceof ServiceError) throw new ApiError(404, e.message);
      throw e;
    }
    return { ok: true };
  },
);
