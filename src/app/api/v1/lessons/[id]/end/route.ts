import { route } from "@/lib/api/session";
import { finishLesson } from "@/lib/tutor/lesson";

// The learner presses "End lesson".
export const POST = route<RouteContext<"/api/v1/lessons/[id]/end">>(["student", "adult"], async ({ user }, _r, ctx) => {
  const { id } = await ctx.params;
  await finishLesson(user.id, id);
  return { ok: true };
});
