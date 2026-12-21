// How a topic's mastery score (0 to 100) moves after one question.
// A correct answer without hints raises it most, one after hints a little,
// and a wrong answer lowers it. Gains shrink as the score nears 100.
export type Outcome = "correct_no_hints" | "correct_with_hints" | "incorrect";

export function nextScore(score: number, outcome: Outcome): number {
  const s = Math.min(100, Math.max(0, score));
  let next: number;
  switch (outcome) {
    case "correct_no_hints":
      next = s + Math.max(4, Math.round((100 - s) * 0.25));
      break;
    case "correct_with_hints":
      next = s + Math.max(2, Math.round((100 - s) * 0.1));
      break;
    case "incorrect":
      next = s - Math.max(3, Math.round(s * 0.1));
      break;
  }
  return Math.min(100, Math.max(0, next));
}
