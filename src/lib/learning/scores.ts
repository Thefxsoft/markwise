// Pure rules for mastery scores (0 to 100). No database access here.

export { nextScore, type Outcome } from "@/lib/tutor/mastery";

const DAY = 86_400_000;
// Scores hold for three weeks, then fade 2 points a week so the topic comes
// back for review. They never fade below 60% of the earned score.
const FADE_AFTER_WEEKS = 3;
const FADE_PER_WEEK = 2;
const FADE_FLOOR = 0.6;

export function effectiveScore(score: number, lastPractisedAt: string | Date | null, now = new Date()): number {
  if (!lastPractisedAt) return score;
  const weeks = (now.getTime() - new Date(lastPractisedAt).getTime()) / (7 * DAY);
  if (weeks <= FADE_AFTER_WEEKS) return score;
  const faded = score - Math.floor(weeks - FADE_AFTER_WEEKS) * FADE_PER_WEEK;
  return Math.max(Math.round(score * FADE_FLOOR), Math.min(score, faded));
}

// Starting score from the diagnostic quiz: share of the topic's questions
// answered correctly. 0 of 1 -> 15, 1 of 2 -> 43, 2 of 2 -> 70.
export function diagnosticScore(correct: number, asked: number): number {
  if (asked <= 0) return 0;
  return Math.round(15 + 55 * (correct / asked));
}

// A mistake becomes "recurring" once it has shown up this many times.
export const RECURRING_MISTAKE_COUNT = 2;
export const MAX_RECURRING_MISTAKES = 5;
