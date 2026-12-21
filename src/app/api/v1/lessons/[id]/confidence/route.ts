import { ApiError, jsonBody, route } from "@/lib/api/session";
import { LessonError, rateConfidence } from "@/lib/tutor/lesson";

// { confidence: 1..5 } at the end of a lesson.
export const POST = route<RouteContext<"/api/v1/lessons/[id]/confidence">>(["student", "adult"], async ({ user }, request, ctx) => {
  const { id } = await ctx.params;
  const { confidence } = await jsonBody(request);
  try {
    await rateConfidence(user.id, id, Number(confidence));
  } catch (e) {
    if (e instanceof LessonError) throw new ApiError(400, e.message);
    throw e;
  }
  return { ok: true };
});
