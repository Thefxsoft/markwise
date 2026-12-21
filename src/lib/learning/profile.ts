// Works out the learner profile from recent question attempts. Learning data
// only: pace, hint use and which explanation style works.

export type Attempt = {
  outcome: "correct_no_hints" | "correct_with_hints" | "incorrect" | "not_covered";
  hintsUsed: number;
  seconds: number | null;
  explanationStyle: "visual" | "step_by_step" | "real_life" | null;
};

export type Profile = {
  avgSecondsPerQuestion: number | null;
  avgHintsPerQuestion: number | null;
  explanationStyle: "visual" | "step_by_step" | "real_life" | null;
  attemptsCounted: number;
};

const MIN_STYLE_ATTEMPTS = 3;

export function buildProfile(attempts: Attempt[], current: Profile["explanationStyle"] = null): Profile {
  const answered = attempts.filter((a) => a.outcome !== "not_covered");
  const timed = answered.filter((a) => a.seconds !== null);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) / 100 : null);

  // Style that works: the one with the best success rate (hints count half),
  // once it has been tried a few times. Otherwise keep what we had.
  let best: Profile["explanationStyle"] = current;
  let bestRate = -1;
  for (const style of ["visual", "step_by_step", "real_life"] as const) {
    const tried = answered.filter((a) => a.explanationStyle === style);
    if (tried.length < MIN_STYLE_ATTEMPTS) continue;
    const rate =
      tried.reduce((s, a) => s + (a.outcome === "correct_no_hints" ? 1 : a.outcome === "correct_with_hints" ? 0.5 : 0), 0) /
      tried.length;
    if (rate > bestRate) {
      bestRate = rate;
      best = style;
    }
  }

  return {
    avgSecondsPerQuestion: avg(timed.map((a) => a.seconds!)),
    avgHintsPerQuestion: avg(answered.map((a) => a.hintsUsed)),
    explanationStyle: best,
    attemptsCounted: answered.length,
  };
}
