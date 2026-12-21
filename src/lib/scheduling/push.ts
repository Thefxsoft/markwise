import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Push notifications through Expo's push service, which delivers to Apple and
// Google. Messages carry no learning data: just what is due and when.
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export type PushMessage = { title: string; body: string; data?: Record<string, string> };

export async function pushToUsers(admin: SupabaseClient, userIds: string[], msg: PushMessage) {
  if (!userIds.length) return 0;
  const { data: tokens } = await admin.from("push_tokens").select("token").in("user_id", userIds);
  const list = (tokens ?? []).map((t) => t.token as string);
  if (!list.length) return 0;

  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
    },
    body: JSON.stringify(list.map((to) => ({ to, sound: "default", title: msg.title, body: msg.body, data: msg.data ?? {} }))),
  });
  if (!res.ok) throw new Error(`Expo push failed: ${res.status}`);

  // Forget phones that have uninstalled the app or turned notifications off.
  const out = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  const gone = (out.data ?? [])
    .map((r, i) => (r.status === "error" && r.details?.error === "DeviceNotRegistered" ? list[i] : null))
    .filter((t): t is string => Boolean(t));
  if (gone.length) await admin.from("push_tokens").delete().in("token", gone);
  return list.length - gone.length;
}
