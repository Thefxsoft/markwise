import { ApiError, jsonBody, route } from "@/lib/api/session";
import { addChild } from "@/lib/services/accounts";

// Parent adds a child: { first_name, stage_code, year_group, course_id, tier?,
// current_grade?, target_grade?, username, pin, pin_confirm }
export const POST = route(["parent"], async ({ supabase, user }, request) => {
  const res = await addChild(supabase, user.id, await jsonBody(request));
  if (!res.ok) throw new ApiError(400, res.error);
  return { ok: true, learnerId: res.learnerId };
});
