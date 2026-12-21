import { all, create } from "mathjs";

// A locked-down maths engine. The tutor model never does arithmetic itself:
// it calls `calculate`, and answers are checked here.
const math = create(all, { number: "BigNumber", precision: 32 });
const evaluate = math.evaluate.bind(math);
const blocked = () => {
  throw new Error("Not allowed");
};
// From the mathjs security guidance: remove functions that can define or run code.
math.import(
  {
    import: blocked,
    createUnit: blocked,
    evaluate: blocked,
    parse: blocked,
    simplify: blocked,
    derivative: blocked,
    resolve: blocked,
    reviver: blocked,
  },
  { override: true },
);

const MAX_EXPRESSION = 200;

function format(value: unknown): string {
  return math.format(value as never, { precision: 14 });
}

export function calculate(expression: string): { result: string } | { error: string } {
  const expr = expression.trim();
  if (!expr || expr.length > MAX_EXPRESSION) return { error: "Give one expression of up to 200 characters." };
  if (/[;=]/.test(expr)) return { error: "Give a single expression to evaluate, without = or ;." };
  try {
    const value = evaluate(expr);
    if (typeof value === "function") return { error: "That is not a calculation." };
    return { result: format(value) };
  } catch (e) {
    return { error: `Could not calculate: ${(e as Error).message}` };
  }
}

// --- answer checking ---------------------------------------------------------

export type AnswerResult = "correct" | "incorrect" | "unsure";

function normalise(s: string) {
  return s
    .toLowerCase()
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "($1+$2/$3)") // mixed numbers: 1 1/24
    .replace(/[£$€%]/g, "")
    .replace(/\s+/g, "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/^([a-z]\w*)=/, "") // "x = 4" -> "4"
    .replace(/\.$/, "");
}

function asNumber(s: string): number | null {
  if (!/^[0-9+\-*/^().,e]+$/.test(s) || /[a-df-z]/.test(s)) return null;
  try {
    const v = evaluate(s.replace(/,(?=\d{3}\b)/g, ""));
    const n = Number(math.number(v as never));
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function sameNumber(a: number, b: number) {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

function compareOne(given: string, expected: string): AnswerResult {
  const g = normalise(given);
  const e = normalise(expected);
  if (!g) return "incorrect";
  if (g === e) return "correct";
  const gn = asNumber(g);
  const en = asNumber(e);
  if (gn !== null && en !== null) return sameNumber(gn, en) ? "correct" : "incorrect";
  if (en !== null && gn === null) return "unsure"; // e.g. written in words: let the tutor judge or flag
  return "unsure";
}

// Compares a learner's answer with the verified final answer. Lists ("2, 3")
// are compared item by item, in any order.
export function checkAnswer(given: string, expected: string): AnswerResult {
  const split = (s: string) =>
    s
      .split(/\s*(?:;|,(?!\d{3}\b)|\band\b)\s*/)
      .map((x) => x.trim())
      .filter(Boolean);
  const gs = split(given);
  const es = split(expected);
  if (es.length <= 1) return compareOne(given, expected);
  if (gs.length !== es.length) return "incorrect";
  const remaining = [...es];
  let unsure = false;
  for (const g of gs) {
    const i = remaining.findIndex((e) => compareOne(g, e) === "correct");
    if (i >= 0) remaining.splice(i, 1);
    else if (remaining.some((e) => compareOne(g, e) === "unsure")) unsure = true;
    else return "incorrect";
  }
  return unsure ? "unsure" : "correct";
}
