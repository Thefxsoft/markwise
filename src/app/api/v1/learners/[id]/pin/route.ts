import { ApiError, jsonBody, route } from "@/lib/api/session";
import { resetChildPin, ServiceError } from "@/lib/services/progress";

// { pin, pinConfirm }: a parent sets a new login PIN for their child.
export const PUT = route<RouteContext<"/api/v1/learners/[id]/pin">>(["parent"], async ({ supabase }, request, ctx) => {
  const { id } = await ctx.params;
  try {
    await resetChildPin(supabase, id, await jsonBody(request));
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
  return { ok: true };
});
