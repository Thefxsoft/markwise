import { ApiError, jsonBody, route } from "@/lib/api/session";
import { LessonError, takeTurn } from "@/lib/tutor/lesson";

// A typed message from the learner: { text } -> the tutor's reply.
export const POST = route<RouteContext<"/api/v1/lessons/[id]/messages">>(["student", "adult"], async ({ user }, request, ctx) => {
  const { id } = await ctx.params;
  const { text } = await jsonBody(request);
  if (typeof text !== "string" || !text.trim()) throw new ApiError(400, "Type a message first.");
  try {
    return await takeTurn(user.id, id, text);
  } catch (e) {
    if (e instanceof LessonError) throw new ApiError(400, e.message);
    throw e;
  }
});
