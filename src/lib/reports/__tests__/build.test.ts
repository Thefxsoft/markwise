import { describe, expect, it } from "vitest";
import { buildReport, reportEmail } from "../build";

const base = {
  firstName: "Mia",
  forAdult: false,
  weekStart: "2026-12-14",
  lessons: [
    { status: "completed", scheduled: true, minutes: 25 },
    { status: "missed", scheduled: true, minutes: 0 },
    { status: "completed", scheduled: true, minutes: 24 },
    { status: "cancelled", scheduled: true, minutes: 0 },
  ],
  topics: [
    { title: "Fractions", before: 40, after: 62, practised: true, notCovered: false },
    { title: "Ratio", before: 70, after: 78, practised: true, notCovered: false },
    { title: "Algebra", before: 20, after: 25, practised: true, notCovered: false },
    { title: "Surds", before: null, after: null, practised: false, notCovered: true },
    { title: "Decimals", before: 85, after: 85, practised: false, notCovered: false },
  ],
  recurringMistakes: ["Adding the denominators"],
  nextWeekTopics: ["Algebra", "Fractions"],
  nextWeekBooked: 3,
};

describe("buildReport", () => {
  it("counts attendance against booked lessons", () => {
    expect(buildReport(base).attendance).toEqual({ attended: 2, booked: 3, minutes: 49 });
  });
  it("ranks topics and lists only those practised", () => {
    const r = buildReport(base);
    expect(r.strongest).toEqual(["Decimals", "Ratio"]);
    expect(r.weakest).toEqual(["Algebra", "Fractions"]);
    expect(r.topics.map((t) => t.title)).toEqual(["Fractions", "Ratio", "Algebra"]);
  });
  it("gives one tip to the parent, about attendance first", () => {
    expect(buildReport(base).tip).toMatch(/^Help Mia keep to lesson times/);
    const full = buildReport({ ...base, lessons: base.lessons.filter((l) => l.status !== "missed") });
    expect(full.tip).toMatch(/^Ask Mia to explain Algebra/);
  });
  it("writes to adults directly", () => {
    const r = buildReport({ ...base, forAdult: true, lessons: [] });
    expect(r.tip).toMatch(/^Explain Algebra out loud/);
    expect(reportEmail(r, true).subject).toBe("Your Markwise week: 0 of 0 lessons");
  });
  it("escapes the email", () => {
    const r = buildReport({ ...base, firstName: "<b>" });
    expect(reportEmail(r, false).html).not.toContain("<b>'s");
  });
});
