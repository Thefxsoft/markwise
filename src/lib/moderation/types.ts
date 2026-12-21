import type { Usage } from "@/lib/tutor/pricing";

export type Speaker = "learner" | "tutor";

export type Verdict = {
  // ok: show or speak it. unsafe: don't. safeguarding: a learner may be at risk.
  verdict: "ok" | "unsafe" | "safeguarding";
  categories: string[];
  // A hint for the human reviewer only: the concern seems to involve home.
  aboutHome: boolean;
  model: string;
  usage: Usage;
};

// Second safety layer, after the keyword rules. Any provider behind this
// interface can be swapped in with one new file and MODERATION_PROVIDER.
export interface Moderator {
  check(text: string, ctx: { speaker: Speaker; isAdult: boolean }): Promise<Verdict>;
}

export class ModerationUnavailable extends Error {}
