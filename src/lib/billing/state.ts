import { EXAM_PASS_PLAN, EXAM_PASS_PRODUCT, EXTRA_CHILD_PRODUCTS, examSeasonEnd, PLAN_PRODUCTS, TOPUP_PRODUCTS, VOICE_MINUTES, type Interval, type Plan } from "./plans";

// The part of RevenueCat's GET /v1/subscribers/{id} response we use.
export type RcSubscriber = {
  subscriptions?: Record<
    string,
    {
      expires_date: string | null;
      purchase_date: string;
      period_type?: "trial" | "intro" | "normal" | "prepaid";
      store?: string;
      unsubscribe_detected_at?: string | null;
      billing_issues_detected_at?: string | null;
      refunded_at?: string | null;
    }
  >;
  non_subscriptions?: Record<string, { id: string; purchase_date: string; store?: string }[]>;
};

export type SubscriptionState = {
  plan: Plan;
  billing_interval: Interval;
  status: "trialing" | "active" | "past_due" | "canceled";
  store: "app_store" | "play_store" | "test" | null;
  product_id: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  extra_children: number;
  voice_minutes_allowed: number;
};

export type Topup = { minutes: number; store_transaction_id: string; purchased_at: string };

// Google Play subscriptions come through as "product:base-plan".
const productId = (key: string) => key.split(":")[0];

const storeOf = (s?: string): SubscriptionState["store"] =>
  s === "app_store" || s === "mac_app_store" ? "app_store" : s === "play_store" ? "play_store" : s ? "test" : null;

// Works out an account's plan from what the stores report. Pure, so it is tested
// without RevenueCat.
export function stateFromSubscriber(sub: RcSubscriber, now = new Date()): { state: SubscriptionState | null; topups: Topup[] } {
  const live = (expires: string | null, refunded?: string | null) => !refunded && (expires === null || new Date(expires) > now);

  // Main plan: the subscription that runs longest; a live one beats an ended one.
  let best: { id: string; s: NonNullable<RcSubscriber["subscriptions"]>[string] } | null = null;
  for (const [key, s] of Object.entries(sub.subscriptions ?? {})) {
    const id = productId(key);
    if (!PLAN_PRODUCTS[id]) continue;
    if (!best || new Date(s.expires_date ?? 8.64e15) > new Date(best.s.expires_date ?? 8.64e15)) best = { id, s };
  }

  let state: SubscriptionState | null = null;
  if (best) {
    const { plan, interval } = PLAN_PRODUCTS[best.id];
    const isLive = live(best.s.expires_date, best.s.refunded_at);
    const trial = best.s.period_type === "trial";
    state = {
      plan,
      billing_interval: interval,
      status: !isLive ? "canceled" : best.s.billing_issues_detected_at ? "past_due" : trial ? "trialing" : "active",
      store: storeOf(best.s.store),
      product_id: best.id,
      trial_ends_at: trial ? best.s.expires_date : null,
      current_period_end: best.s.refunded_at ?? best.s.expires_date,
      cancel_at_period_end: !!best.s.unsubscribe_detected_at,
      extra_children: 0,
      voice_minutes_allowed: VOICE_MINUTES[plan],
    };
  }

  // Exam pass: counts when bought for this exam season and no live plan exists.
  const seasonEnd = examSeasonEnd(now);
  const seasonStart = new Date(seasonEnd.getTime() - 365 * 864e5);
  const pass = Object.entries(sub.non_subscriptions ?? {})
    .filter(([k]) => productId(k) === EXAM_PASS_PRODUCT)
    .flatMap(([, v]) => v).find((p) => new Date(p.purchase_date) > seasonStart);
  if (pass && now < seasonEnd && (!state || state.status === "canceled")) {
    state = {
      plan: EXAM_PASS_PLAN,
      billing_interval: "exam_pass",
      status: "active",
      store: storeOf(pass.store),
      product_id: EXAM_PASS_PRODUCT,
      trial_ends_at: null,
      current_period_end: seasonEnd.toISOString(),
      cancel_at_period_end: true,
      extra_children: 0,
      voice_minutes_allowed: VOICE_MINUTES[EXAM_PASS_PLAN],
    };
  }

  if (state) {
    for (const [key, s] of Object.entries(sub.subscriptions ?? {})) {
      const n = EXTRA_CHILD_PRODUCTS[productId(key)];
      if (n && live(s.expires_date, s.refunded_at)) state.extra_children = Math.max(state.extra_children, n);
    }
    // Each child seat gets the plan's monthly voice hours, shared across the account.
    state.voice_minutes_allowed = VOICE_MINUTES[state.plan] * (1 + state.extra_children);
  }

  const topups: Topup[] = [];
  for (const [key, list] of Object.entries(sub.non_subscriptions ?? {})) {
    const minutes = TOPUP_PRODUCTS[productId(key)];
    if (!minutes) continue;
    for (const p of list) topups.push({ minutes, store_transaction_id: p.id, purchased_at: p.purchase_date });
  }
  return { state, topups };
}

// Lessons are allowed while trialing, active, in the store's billing grace
// period, or cancelled but still inside the paid period.
export function hasAccess(s: Pick<SubscriptionState, "status" | "current_period_end"> | null, now = new Date()) {
  if (!s) return false;
  if (s.status === "trialing" || s.status === "active" || s.status === "past_due") return true;
  return !!s.current_period_end && new Date(s.current_period_end) > now;
}
