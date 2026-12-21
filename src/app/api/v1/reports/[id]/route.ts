import { ApiError, route } from "@/lib/api/session";
import { getReport } from "@/lib/services/progress";

export const GET = route<RouteContext<"/api/v1/reports/[id]">>(["parent", "adult"], async ({ supabase }, _r, ctx) => {
  const { id } = await ctx.params;
  const r = await getReport(supabase, id);
  if (!r) throw new ApiError(404, "Report not found.");
  return r;
});
