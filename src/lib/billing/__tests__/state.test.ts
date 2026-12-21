import { describe, expect, it } from "vitest";
import { hasAccess, stateFromSubscriber } from "../state";

const now = new Date("2027-01-15T12:00:00Z");
const future = "2027-02-01T00:00:00Z";
const past = "2027-01-01T00:00:00Z";

describe("stateFromSubscriber", () => {
  it("is empty with no purchases", () => {
    expect(stateFromSubscriber({}, now).state).toBeNull();
  });

  it("reads a free trial of Standard", () => {
    const { state } = stateFromSubscriber(
      { subscriptions: { "markwise.standard.monthly": { expires_date: future, purchase_date: past, period_type: "trial", store: "app_store" } } },
      now,
    );
    expect(state).toMatchObject({ plan: "standard", status: "trialing", trial_ends_at: future, voice_minutes_allowed: 480, store: "app_store" });
    expect(hasAccess(state, now)).toBe(true);
  });

  it("keeps access to the end of a cancelled period, then stops", () => {
    const sub = { subscriptions: { "markwise.premium.annual": { expires_date: future, purchase_date: past, unsubscribe_detected_at: past, store: "play_store" } } };
    const { state } = stateFromSubscriber(sub, now);
    expect(state).toMatchObject({ plan: "premium", billing_interval: "year", status: "active", cancel_at_period_end: true });
    const later = new Date("2027-03-01T00:00:00Z");
    const ended = stateFromSubscriber(sub, later).state;
    expect(ended?.status).toBe("canceled");
    expect(hasAccess(ended, later)).toBe(false);
  });

  it("ends access at once on a refund", () => {
    const { state } = stateFromSubscriber(
      { subscriptions: { "markwise.standard.monthly": { expires_date: future, purchase_date: past, refunded_at: "2027-01-10T00:00:00Z" } } },
      now,
    );
    expect(state?.status).toBe("canceled");
    expect(hasAccess(state, now)).toBe(false);
  });

  it("keeps access during a billing problem", () => {
    const { state } = stateFromSubscriber(
      { subscriptions: { "markwise.standard.monthly": { expires_date: future, purchase_date: past, billing_issues_detected_at: past } } },
      now,
    );
    expect(state?.status).toBe("past_due");
    expect(hasAccess(state, now)).toBe(true);
  });

  it("adds extra children and their voice hours", () => {
    const { state } = stateFromSubscriber(
      {
        subscriptions: {
          "markwise.premium.monthly": { expires_date: future, purchase_date: past },
          "markwise.extrachild.2.monthly": { expires_date: future, purchase_date: past },
          "markwise.extrachild.3.monthly": { expires_date: past, purchase_date: past },
        },
      },
      now,
    );
    expect(state).toMatchObject({ extra_children: 2, voice_minutes_allowed: 1200 * 3 });
  });

  it("gives an exam pass until the end of the summer exams", () => {
    const { state } = stateFromSubscriber({ non_subscriptions: { "markwise.exampass": [{ id: "t1", purchase_date: "2026-12-20T00:00:00Z", store: "app_store" }] } }, now);
    expect(state).toMatchObject({ billing_interval: "exam_pass", status: "active", current_period_end: "2027-06-30T23:59:59.000Z", cancel_at_period_end: true });
  });

  it("reads Google Play product:base-plan ids", () => {
    const { state } = stateFromSubscriber({ subscriptions: { "markwise.premium.monthly:monthly": { expires_date: future, purchase_date: past, store: "play_store" } } }, now);
    expect(state).toMatchObject({ plan: "premium", product_id: "markwise.premium.monthly", store: "play_store" });
  });

  it("lists voice top-ups", () => {
    const { topups } = stateFromSubscriber({ non_subscriptions: { "markwise.voice.5h": [{ id: "a", purchase_date: past }, { id: "b", purchase_date: now.toISOString() }] } }, now);
    expect(topups.map((t) => [t.store_transaction_id, t.minutes])).toEqual([
      ["a", 300],
      ["b", 300],
    ]);
  });
});
