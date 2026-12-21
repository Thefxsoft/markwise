import { ApiError, jsonBody, route } from "@/lib/api/session";
import { forgetPushToken, registerPushToken } from "@/lib/services/schedule";

// The app registers the phone for notifications: { token, platform }.
export const POST = route("any", async ({ supabase, user }, request) => {
  const res = await registerPushToken(supabase, user.id, await jsonBody(request));
  if (!res.ok) throw new ApiError(400, res.error);
  return { ok: true };
});

// On sign-out: { token }.
export const DELETE = route("any", async ({ supabase }, request) => {
  const { token } = await jsonBody(request);
  if (typeof token === "string") await forgetPushToken(supabase, token);
  return { ok: true };
});
