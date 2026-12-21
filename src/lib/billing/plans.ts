// Plans from the brief. Prices live in App Store Connect and Google Play
// (£24.99 and £44.99 a month, 20% off yearly); the app shows the store's price.
// Product ids must match the ones created in both stores and in RevenueCat.

export type Plan = "standard" | "premium";
export type Interval = "month" | "year" | "exam_pass";

export const VOICE_MINUTES: Record<Plan, number> = { standard: 8 * 60, premium: 20 * 60 };

export const PLAN_PRODUCTS: Record<string, { plan: Plan; interval: Exclude<Interval, "exam_pass"> }> = {
  "markwise.standard.monthly": { plan: "standard", interval: "month" },
  "markwise.standard.annual": { plan: "standard", interval: "year" },
  "markwise.premium.monthly": { plan: "premium", interval: "month" },
  "markwise.premium.annual": { plan: "premium", interval: "year" },
};

// One payment that runs to the end of the summer exams (EXAM_SEASON_END).
export const EXAM_PASS_PRODUCT = "markwise.exampass";
export const EXAM_PASS_PLAN: Plan = "standard";

// App stores have no per-child pricing, so the 50% sibling discount is sold
// as add-on subscriptions for 1, 2 or 3 extra children.
export const EXTRA_CHILD_PRODUCTS: Record<string, number> = {
  "markwise.extrachild.1.monthly": 1,
  "markwise.extrachild.2.monthly": 2,
  "markwise.extrachild.3.monthly": 3,
  "markwise.extrachild.1.annual": 1,
  "markwise.extrachild.2.annual": 2,
  "markwise.extrachild.3.annual": 3,
};

// Consumable: adds voice minutes to the month it is bought in.
export const TOPUP_PRODUCTS: Record<string, number> = { "markwise.voice.5h": 5 * 60 };

export function examSeasonEnd(now = new Date()): Date {
  const configured = process.env.EXAM_SEASON_END; // e.g. 2027-06-30
  if (configured) return new Date(`${configured}T23:59:59Z`);
  // Default: 30 June of this year, or next year once this summer has passed.
  const y = now.getUTCMonth() > 5 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return new Date(Date.UTC(y, 5, 30, 23, 59, 59));
}
