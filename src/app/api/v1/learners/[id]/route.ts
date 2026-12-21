import { ApiError, jsonBody, route } from "@/lib/api/session";
import { deleteChild, PrivacyError } from "@/lib/services/privacy";

// { confirm: "DELETE" }: a parent deletes one child and all their data.
export const DELETE = route<RouteContext<"/api/v1/learners/[id]">>(["parent"], async ({ supabase }, request, ctx) => {
  const { id } = await ctx.params;
  try {
    await deleteChild(supabase, id, (await jsonBody(request)).confirm);
  } catch (e) {
    if (e instanceof PrivacyError) throw new ApiError(400, e.message);
    throw e;
  }
  return { ok: true };
});
