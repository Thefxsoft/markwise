import { describe, expect, it } from "vitest";
import { planLesson, type PlannerMastery, type PlannerTopic } from "../planner";
import { diagnosticScore, effectiveScore } from "../scores";
import { buildProfile } from "../profile";

const now = new Date("2026-12-21T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const t = (id: string, sortOrder: number, prerequisiteIds: string[] = [], tiers: string[] = []): PlannerTopic => ({
  id,
  sortOrder,
  tiers,
  prerequisiteIds,
});
const m = (topicId: string, score: number, lastDays = 2, notCoveredYet = false): PlannerMastery => ({
  topicId,
  score,
  notCoveredYet,
  lastPractisedAt: daysAgo(lastDays),
});

describe("planLesson", () => {
  const topics = [t("fractions", 1), t("decimals", 2), t("algebraic-fractions", 3, ["fractions"]), t("ratio", 4), t("surds", 5, [], ["higher"])];

  it("mixes weakest, review and stretch at 60/30/10", () => {
    const plan = planLesson(topics, [m("fractions", 60), m("decimals", 30), m("algebraic-fractions", 70, 20)], {
      tier: "foundation",
      lessonMinutes: 25,
      now,
    });
    expect(plan).toEqual([
      { topicId: "decimals", role: "focus", share: 0.6 },
      { topicId: "algebraic-fractions", role: "review", share: 0.3 },
      { topicId: "ratio", role: "stretch", share: 0.1 },
    ]);
  });

  it("teaches a weak prerequisite first", () => {
    const plan = planLesson(topics, [m("fractions", 40), m("algebraic-fractions", 20), m("decimals", 90)], {
      tier: null,
      lessonMinutes: 25,
      now,
    });
    expect(plan[0]).toEqual({ topicId: "fractions", role: "focus", share: 0.6 });
    expect(plan.map((p) => p.topicId)).not.toContain("algebraic-fractions");
  });

  it("skips topics not covered yet and other tiers", () => {
    const plan = planLesson(topics, [m("fractions", 10, 2, true), m("decimals", 40)], { tier: "foundation", lessonMinutes: 25, now });
    const ids = plan.map((p) => p.topicId);
    expect(ids).not.toContain("fractions");
    expect(ids).not.toContain("surds");
    expect(ids).not.toContain("algebraic-fractions"); // its prerequisite is not covered yet
  });

  it("gives longer lessons two focus topics", () => {
    const plan = planLesson(topics, [m("fractions", 30), m("decimals", 20), m("ratio", 25)], { tier: null, lessonMinutes: 30, now });
    expect(plan.filter((p) => p.role === "focus").map((p) => p.topicId)).toEqual(["decimals", "ratio"]);
  });

  it("starts at the beginning with no data", () => {
    const plan = planLesson(topics, [], { tier: "foundation", lessonMinutes: 25, now });
    expect(plan[0]).toEqual({ topicId: "fractions", role: "focus", share: 0.9 });
  });

  it("brings faded topics back", () => {
    const plan = planLesson([t("a", 1), t("b", 2)], [m("a", 85, 2), m("b", 85, 70)], { tier: null, lessonMinutes: 25, now });
    expect(plan[0].topicId).toBe("b"); // faded below 80 so it needs focus again
  });
});

describe("scores", () => {
  it("fades after three weeks, never below 60%", () => {
    expect(effectiveScore(80, daysAgo(14), now)).toBe(80);
    expect(effectiveScore(80, daysAgo(35), now)).toBe(76);
    expect(effectiveScore(80, daysAgo(700), now)).toBe(48);
    expect(effectiveScore(50, null, now)).toBe(50);
  });
  it("sets diagnostic starting scores", () => {
    expect([diagnosticScore(0, 1), diagnosticScore(1, 2), diagnosticScore(2, 2)]).toEqual([15, 43, 70]);
  });
});

describe("buildProfile", () => {
  it("measures pace, hints and the style that works", () => {
    const p = buildProfile([
      { outcome: "correct_no_hints", hintsUsed: 0, seconds: 60, explanationStyle: "visual" },
      { outcome: "correct_no_hints", hintsUsed: 0, seconds: 40, explanationStyle: "visual" },
      { outcome: "correct_with_hints", hintsUsed: 2, seconds: 90, explanationStyle: "visual" },
      { outcome: "incorrect", hintsUsed: 2, seconds: null, explanationStyle: "step_by_step" },
      { outcome: "not_covered", hintsUsed: 0, seconds: null, explanationStyle: null },
    ]);
    expect(p).toEqual({ avgSecondsPerQuestion: 63.33, avgHintsPerQuestion: 1, explanationStyle: "visual", attemptsCounted: 4 });
  });
});
