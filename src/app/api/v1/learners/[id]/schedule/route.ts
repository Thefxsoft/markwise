import { ApiError, jsonBody, route } from "@/lib/api/session";
import { getSchedule, setSchedule } from "@/lib/services/schedule";

// The weekly lesson schedule and the booked lessons. The learner can read it;
// only the account holder (parent, or the adult learner) can change it.
export const GET = route<RouteContext<"/api/v1/learners/[id]/schedule">>(["parent", "adult", "student"], async ({ supabase }, _r, ctx) => {
  const { id } = await ctx.params;
  const s = await getSchedule(supabase, id);
  if (s.lessonMinutes === null) throw new ApiError(404, "Learner not found.");
  return s;
});

// { slots: [{ dayOfWeek: 0-6 (0 = Sunday), startTime: "HH:MM" }] }
export const PUT = route<RouteContext<"/api/v1/learners/[id]/schedule">>(["parent", "adult"], async ({ supabase }, request, ctx) => {
  const { id } = await ctx.params;
  const res = await setSchedule(supabase, id, await jsonBody(request));
  if (!res.ok) throw new ApiError(400, res.error);
  return { ok: true };
});
