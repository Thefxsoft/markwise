import { ApiError, jsonBody, route } from "@/lib/api/session";
import { normaliseUkMobile } from "@/lib/scheduling/sms";

// Text-message lesson reminders to the account holder's own UK mobile.
export const GET = route(["parent", "adult"], async ({ supabase, user }) => {
  const { data } = await supabase.from("accounts").select("sms_phone, sms_reminders").eq("id", user.id).single();
  return { phone: data?.sms_phone ?? null, enabled: data?.sms_reminders ?? false };
});

// { enabled: boolean, phone?: string }
export const PUT = route(["parent", "adult"], async ({ supabase, user }, request) => {
  const body = await jsonBody(request);
  const enabled = body.enabled === true;
  const phone = typeof body.phone === "string" && body.phone.trim() ? normaliseUkMobile(body.phone) : null;
  if (typeof body.phone === "string" && body.phone.trim() && !phone) throw new ApiError(400, "Enter a UK mobile number, like 07700 900123.");
  if (enabled && !phone) throw new ApiError(400, "Enter your mobile number to get texts.");
  const { error } = await supabase.from("accounts").update({ sms_phone: phone, sms_reminders: enabled }).eq("id", user.id);
  if (error) throw new ApiError(400, "That didn't save. Please try again.");
  return { phone, enabled };
});
