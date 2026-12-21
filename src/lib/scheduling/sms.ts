import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Text messages through Twilio, only to account holders who turned them on.
// Without TWILIO_* settings nothing is sent and push notifications still work.

export function normaliseUkMobile(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, "");
  const m = digits.match(/^(?:\+44|0044|0)(7\d{9})$/);
  return m ? `+44${m[1]}` : null;
}

export async function sendSms(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from: Record<string, string> | null = process.env.TWILIO_MESSAGING_SERVICE_SID
    ? { MessagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID }
    : process.env.TWILIO_FROM
      ? { From: process.env.TWILIO_FROM }
      : null;
  if (!sid || !token || !from) return false;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, Body: body, ...from }),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}`);
  return true;
}

export async function textAccountHolder(admin: SupabaseClient, accountId: string, body: string) {
  const { data } = await admin.from("accounts").select("sms_phone, sms_reminders").eq("id", accountId).maybeSingle();
  if (!data?.sms_reminders || !data.sms_phone) return false;
  return sendSms(data.sms_phone, body);
}
