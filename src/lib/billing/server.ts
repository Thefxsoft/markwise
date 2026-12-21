import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { londonDate, londonToUtc } from "@/lib/scheduling/time";
import { fetchSubscriber } from "./revenuecat";
import { hasAccess, stateFromSubscriber, type SubscriptionState } from "./state";

// Set BILLING_ENFORCED=false to try lessons before the stores are set up.
export const billingEnforced = () => process.env.BILLING_ENFORCED !== "false";

export class BillingError extends Error {
  constructor(
    message: string,
    readonly code: "no_plan" | "no_seat" | "voice_used_up",
  ) {
    super(message);
  }
}

// Recomputes an account's plan from RevenueCat. Called by the webhook and
// straight after a purchase in the app. The app user id is the account id.
export async function syncAccount(admin: SupabaseClient, accountId: string, now = new Date()) {
  const { state, topups } = stateFromSubscriber(await fetchSubscriber(accountId), now);
  if (state) {
    const { error } = await admin
      .from("subscriptions")
      .upsert({ account_id: accountId, ...state, synced_at: now.toISOString(), updated_at: now.toISOString() }, { onConflict: "account_id" });
    if (error) throw error;
  }
  if (topups.length) {
    const { error } = await admin
      .from("voice_topups")
      .upsert(topups.map((t) => ({ account_id: accountId, ...t })), { onConflict: "store_transaction_id", ignoreDuplicates: true });
    if (error) throw error;
  }
  return state;
}

function monthStart(now: Date) {
  const { date } = londonDate(now);
  return londonToUtc(`${date.slice(0, 7)}-01`, "00:00");
}

export type Billing = {
  enforced: boolean;
  hasAccess: boolean;
  plan: SubscriptionState["plan"] | null;
  interval: SubscriptionState["billing_interval"] | null;
  status: SubscriptionState["status"] | "none";
  store: SubscriptionState["store"];
  trialEndsAt: string | null;
  periodEnd: string | null;
  renews: boolean;
  seats: number;
  voice: { allowedMinutes: number; topupMinutes: number; usedMinutes: number; leftMinutes: number };
};

export async function getBilling(admin: SupabaseClient, accountId: string, now = new Date()): Promise<Billing> {
  const [{ data: sub }, { data: topups }, { data: usedSeconds }] = await Promise.all([
    admin.from("subscriptions").select("*").eq("account_id", accountId).maybeSingle(),
    admin.from("voice_topups").select("minutes").eq("account_id", accountId).gte("purchased_at", monthStart(now).toISOString()),
    admin.rpc("voice_seconds_this_month", { p_account_id: accountId }),
  ]);
  const access = hasAccess(sub, now);
  const allowed = access ? (sub?.voice_minutes_allowed ?? 0) : 0;
  const topupMinutes = (topups ?? []).reduce((s, t) => s + t.minutes, 0);
  const usedMinutes = Math.ceil(Number(usedSeconds ?? 0) / 60);
  return {
    enforced: billingEnforced(),
    hasAccess: access,
    plan: sub?.plan ?? null,
    interval: sub?.billing_interval ?? null,
    status: sub?.status ?? "none",
    store: sub?.store ?? null,
    trialEndsAt: sub?.trial_ends_at ?? null,
    periodEnd: sub?.current_period_end ?? null,
    renews: !!sub && !sub.cancel_at_period_end && sub.billing_interval !== "exam_pass",
    seats: access ? 1 + (sub?.extra_children ?? 0) : 0,
    voice: { allowedMinutes: allowed, topupMinutes, usedMinutes, leftMinutes: Math.max(0, allowed + topupMinutes - usedMinutes) },
  };
}

// Checked when a lesson starts. Children past the paid seats (oldest first) are
// asked to wait for an extra-child add-on.
export async function requireLessonAccess(admin: SupabaseClient, learnerId: string) {
  if (!billingEnforced()) return;
  const { data: learner } = await admin.from("learners").select("account_id, is_account_holder").eq("id", learnerId).single();
  const billing = await getBilling(admin, learner!.account_id);
  if (!billing.hasAccess) {
    throw new BillingError(
      learner!.is_account_holder ? "Start your free trial to begin lessons." : "Your lessons are paused. Ask your parent to check the Markwise plan.",
      "no_plan",
    );
  }
  if (!learner!.is_account_holder) {
    const { data: kids } = await admin
      .from("learners")
      .select("id")
      .eq("account_id", learner!.account_id)
      .eq("is_account_holder", false)
      .is("deleted_at", null)
      .order("created_at");
    const index = (kids ?? []).findIndex((k) => k.id === learnerId);
    if (index >= billing.seats) throw new BillingError("Ask your parent to add you to the Markwise plan.", "no_seat");
  }
}

// Voice turns stop when the month's minutes are used; lessons carry on by text.
export async function requireVoiceMinutes(admin: SupabaseClient, learnerId: string) {
  if (!billingEnforced()) return;
  const { data: learner } = await admin.from("learners").select("account_id").eq("id", learnerId).single();
  const billing = await getBilling(admin, learner!.account_id);
  if (billing.voice.leftMinutes <= 0) {
    throw new BillingError("This month's voice hours are used up, so let's carry on by typing.", "voice_used_up");
  }
}
