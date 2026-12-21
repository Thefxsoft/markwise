// The lesson planner. Before each lesson it picks topics in roughly this mix:
// 60% weakest topics, 30% spaced review, 10% stretch. Prerequisites come
// first: if a topic's prerequisite is weak, the prerequisite is taught instead.
// Pure function: the caller loads topics and mastery.

import { effectiveScore } from "./scores";

export type PlannerTopic = {
  id: string;
  sortOrder: number;
  tiers: string[];
  prerequisiteIds: string[];
};

export type PlannerMastery = {
  topicId: string;
  score: number;
  notCoveredYet: boolean;
  lastPractisedAt: string | null;
};

export type Role = "focus" | "review" | "stretch";
export type PlannedTopic = { topicId: string; role: Role; share: number };

export const MIX = { focus: 0.6, review: 0.3, stretch: 0.1 } as const;
const WEAK = 50; // below this a prerequisite is taught first
const SECURE = 80; // at or above this a topic no longer needs focus
const REVIEW_AFTER_DAYS = 7;

export function planLesson(
  topics: PlannerTopic[],
  mastery: PlannerMastery[],
  opts: { tier: string | null; lessonMinutes: number; now?: Date },
): PlannedTopic[] {
  const now = opts.now ?? new Date();
  const eligible = topics.filter((t) => !opts.tier || t.tiers.length === 0 || t.tiers.includes(opts.tier));
  const byId = new Map(eligible.map((t) => [t.id, t]));
  const m = new Map(mastery.map((x) => [x.topicId, x]));
  const covered = (id: string) => byId.has(id) && !m.get(id)?.notCoveredYet;
  const score = (id: string) => {
    const x = m.get(id);
    return x ? effectiveScore(x.score, x.lastPractisedAt, now) : null;
  };
  const order = (a: string, b: string) => byId.get(a)!.sortOrder - byId.get(b)!.sortOrder;

  const pool = eligible.map((t) => t.id).filter(covered);
  const measured = pool.filter((id) => score(id) !== null);
  const unmeasured = pool.filter((id) => score(id) === null);
  const chosen = new Set<string>();

  // Walk down to the weakest prerequisite that still needs work.
  const rootCause = (id: string, seen = new Set<string>()): string => {
    seen.add(id);
    const weak = byId
      .get(id)!
      .prerequisiteIds.filter((p) => covered(p) && !seen.has(p) && (score(p) ?? 0) < WEAK)
      .sort((a, b) => (score(a) ?? 0) - (score(b) ?? 0) || order(a, b));
    return weak.length ? rootCause(weak[0], seen) : id;
  };
  // Ready for a topic once every prerequisite on this course and tier has been
  // covered and is no longer weak.
  const unlocked = (id: string) =>
    byId.get(id)!.prerequisiteIds.every((p) => !byId.has(p) || (covered(p) && (score(p) ?? 0) >= WEAK));

  // Nothing measured yet: start from the first topics in the course.
  if (!measured.length) {
    const first = unmeasured.filter(unlocked).sort(order).slice(0, 2);
    return first.map((topicId, i) => ({ topicId, role: i === 0 ? "focus" : "stretch", share: i === 0 ? 0.9 : 0.1 }));
  }

  // Focus: weakest measured topics, prerequisites first.
  const focusCount = opts.lessonMinutes >= 30 ? 2 : 1;
  const focus: string[] = [];
  for (const id of measured
    .filter((id) => score(id)! < SECURE)
    .sort((a, b) => score(a)! - score(b)! || order(a, b))) {
    const pick = rootCause(id);
    if (!chosen.has(pick)) {
      chosen.add(pick);
      focus.push(pick);
    }
    if (focus.length >= focusCount) break;
  }

  // Review: a topic they have some grip on, practised longest ago.
  const daysSince = (id: string) => {
    const at = m.get(id)?.lastPractisedAt;
    return at ? (now.getTime() - new Date(at).getTime()) / 86_400_000 : Infinity;
  };
  const reviewPool = measured
    .filter((id) => !chosen.has(id) && score(id)! >= WEAK)
    .sort((a, b) => daysSince(b) - daysSince(a) || order(a, b));
  const review = reviewPool.find((id) => daysSince(id) >= REVIEW_AFTER_DAYS) ?? reviewPool[0];
  if (review) chosen.add(review);

  // Stretch: the next new topic they are ready for, else exam-level work on a
  // secure topic.
  const stretch =
    unmeasured.filter((id) => !chosen.has(id) && unlocked(id)).sort(order)[0] ??
    measured.filter((id) => !chosen.has(id) && score(id)! >= SECURE).sort((a, b) => score(b)! - score(a)!)[0];
  if (stretch) chosen.add(stretch);

  // Share out the mix; a missing part's share goes to the focus topics.
  let focusShare: number = MIX.focus + (review ? 0 : MIX.review) + (stretch ? 0 : MIX.stretch);
  let reviewShare: number = MIX.review;
  if (!focus.length) {
    reviewShare += focusShare;
    focusShare = 0;
  }
  if (!focus.length && !review && stretch) {
    return [{ topicId: stretch, role: "stretch", share: 1 }];
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return [
    ...focus.map((topicId) => ({ topicId, role: "focus" as const, share: round(focusShare / focus.length) })),
    ...(review ? [{ topicId: review, role: "review" as const, share: round(reviewShare) }] : []),
    ...(stretch ? [{ topicId: stretch, role: "stretch" as const, share: MIX.stretch }] : []),
  ];
}
