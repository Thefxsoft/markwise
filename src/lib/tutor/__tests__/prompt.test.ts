import { describe, expect, it } from "vitest";
import { buildSystemPrompt, turnNote } from "../prompt";

const base = {
  tutorName: "Ada",
  firstName: "Mia",
  isAdult: false,
  yearGroup: 10,
  subject: "Maths",
  examBoard: "AQA",
  tier: "higher",
  targetGrade: "7",
  goal: null,
  stageName: "GCSE",
  tutorStyle: "Exam-focused.",
  maxTurnSeconds: 30,
  lessonMinutes: 25,
  plan: [{ topicId: "t-1", specRef: "N8", title: "Adding fractions", mastery: 35, prerequisites: ["Equivalent fractions"] }],
  profile: { lastSummary: null, recurringMistakes: [], explanationStyle: null },
};

describe("buildSystemPrompt", () => {
  it("fills the brief's template", () => {
    const p = buildSystemPrompt(base);
    expect(p).toContain("You are Ada, an AI tutor for Mia, who is in Year 10 studying Maths with the AQA exam board.");
    expect(p).toContain("Their target grade is 7.");
    expect(p).toContain("N8 Adding fractions (topic_id: t-1; mastery 35 out of 100; builds on: Equivalent fractions)");
    expect(p).toContain("Keep each turn under 75 words");
    expect(p).toContain("raise_safeguarding_flag");
  });
  it("uses shorter turns for primary", () => {
    expect(buildSystemPrompt({ ...base, maxTurnSeconds: 15 })).toContain("under 38 words");
  });
  it("describes adults without a year group", () => {
    expect(buildSystemPrompt({ ...base, isAdult: true, yearGroup: null })).toContain("Mia, an adult learner studying Maths");
  });
});

describe("turnNote", () => {
  it("tells the tutor to wrap up near the end", () => {
    expect(turnNote(5, 25)).toBe("Lesson clock: 5 of 25 minutes.");
    expect(turnNote(22, 25)).toContain("quick quiz");
    expect(turnNote(25, 25)).toContain("call end_lesson");
  });
});
