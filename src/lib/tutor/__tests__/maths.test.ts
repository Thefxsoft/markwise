import { describe, expect, it } from "vitest";
import { calculate, checkAnswer } from "../maths";
import { nextScore } from "../mastery";
import { mentionsHarm } from "../safeguarding";

describe("calculate", () => {
  it("does exact arithmetic", () => {
    expect(calculate("0.1 + 0.2")).toEqual({ result: "0.3" });
    expect(calculate("3/4 + 1/8")).toEqual({ result: "0.875" });
    expect(calculate("2^10")).toEqual({ result: "1024" });
    expect(calculate("sqrt(144)")).toEqual({ result: "12" });
  });
  it("refuses anything that isn't one expression", () => {
    expect(calculate("x = 3")).toHaveProperty("error");
    expect(calculate("import({})")).toHaveProperty("error");
    expect(calculate('evaluate("1+1")')).toHaveProperty("error");
    expect(calculate("createUnit('foo')")).toHaveProperty("error");
    expect(calculate("")).toHaveProperty("error");
  });
});

describe("checkAnswer", () => {
  it("accepts equivalent numbers", () => {
    expect(checkAnswer("0.5", "1/2")).toBe("correct");
    expect(checkAnswer("x = 4", "4")).toBe("correct");
    expect(checkAnswer(" 12 ", "12")).toBe("correct");
    expect(checkAnswer("£1,200", "1200")).toBe("correct");
    expect(checkAnswer("7/8", "0.875")).toBe("correct");
    expect(checkAnswer("1 1/24", "1 1/24")).toBe("correct");
    expect(checkAnswer("25/24", "1 1/24")).toBe("correct");
    expect(checkAnswer("11/24", "1 1/24")).toBe("incorrect");
  });
  it("rejects wrong numbers", () => {
    expect(checkAnswer("5", "4")).toBe("incorrect");
    expect(checkAnswer("", "4")).toBe("incorrect");
  });
  it("compares lists in any order", () => {
    expect(checkAnswer("3, 2", "2, 3")).toBe("correct");
    expect(checkAnswer("x = 2 and x = -3", "2, -3")).toBe("correct");
    expect(checkAnswer("2", "2, 3")).toBe("incorrect");
  });
  it("is unsure about words it can't parse", () => {
    expect(checkAnswer("four", "4")).toBe("unsure");
    expect(checkAnswer("isosceles triangle", "isosceles")).toBe("unsure");
  });
});

describe("nextScore", () => {
  it("moves the score the right way and stays in range", () => {
    expect(nextScore(40, "correct_no_hints")).toBeGreaterThan(nextScore(40, "correct_with_hints"));
    expect(nextScore(40, "correct_with_hints")).toBeGreaterThan(40);
    expect(nextScore(40, "incorrect")).toBeLessThan(40);
    expect(nextScore(99, "correct_no_hints")).toBe(100);
    expect(nextScore(1, "incorrect")).toBe(0);
  });
});

describe("mentionsHarm", () => {
  it("catches disclosures", () => {
    for (const t of [
      "i want to kill myself",
      "sometimes I self-harm",
      "my dad hits me",
      "I'm not safe at home",
      "i dont want to be alive",
      "I'm scared to go home",
    ]) {
      expect(mentionsHarm(t), t).toBe(true);
    }
  });
  it("leaves maths alone", () => {
    for (const t of ["what is 3 cut into quarters", "the angle hits 90 degrees", "I hate fractions", "kill the x term"]) {
      expect(mentionsHarm(t), t).toBe(false);
    }
  });
});
