// The weekly report, from the brief: attendance, topics with scores before
// and after, the two strongest and two weakest topics, mistakes that keep
// coming back, what next week covers and one thing the reader can do to help.
// Pure function: the caller loads the week's data.

export type ReportInput = {
  firstName: string;
  forAdult: boolean; // adults get their own report, written to them
  weekStart: string; // Monday, YYYY-MM-DD (UK)
  lessons: { status: string; scheduled: boolean; minutes: number }[];
  topics: { title: string; before: number | null; after: number | null; practised: boolean; notCovered: boolean }[];
  recurringMistakes: string[];
  nextWeekTopics: string[];
  nextWeekBooked: number;
};

export type WeeklyReport = {
  weekStart: string;
  firstName: string;
  attendance: { attended: number; booked: number; minutes: number };
  topics: { title: string; before: number | null; after: number | null }[];
  strongest: string[];
  weakest: string[];
  recurringMistakes: string[];
  nextWeek: { topics: string[]; lessonsBooked: number };
  tip: string;
};

export function buildReport(i: ReportInput): WeeklyReport {
  const booked = i.lessons.filter((l) => l.scheduled && l.status !== "cancelled" && l.status !== "rescheduled").length;
  const done = i.lessons.filter((l) => l.status === "completed" || l.status === "stopped");
  const attended = done.length;
  const minutes = Math.round(done.reduce((s, l) => s + l.minutes, 0));

  const practised = i.topics.filter((t) => t.practised);
  const scored = i.topics.filter((t) => !t.notCovered && t.after !== null);
  const byScore = [...scored].sort((a, b) => b.after! - a.after!);
  const strongest = byScore.slice(0, 2).map((t) => t.title);
  const weakest = byScore
    .slice()
    .reverse()
    .filter((t) => !strongest.includes(t.title))
    .slice(0, 2)
    .map((t) => t.title);

  let tip: string;
  if (booked > 0 && attended < booked) {
    tip = i.forAdult
      ? "Try to keep to your lesson times: short, regular lessons build up faster than catching up later."
      : `Help ${i.firstName} keep to lesson times this week: a quiet spot and a 10-minute warning make it easier to start.`;
  } else if (weakest[0]) {
    tip = i.forAdult
      ? `Explain ${weakest[0]} out loud to yourself or a friend: teaching it back helps it stick.`
      : `Ask ${i.firstName} to explain ${weakest[0]} to you. Teaching it back helps it stick, and you don't need to know the answer.`;
  } else {
    tip = i.forAdult ? "Keep going at the same steady pace." : `Tell ${i.firstName} what you noticed they worked hard at this week.`;
  }

  return {
    weekStart: i.weekStart,
    firstName: i.firstName,
    attendance: { attended, booked, minutes },
    topics: practised.map((t) => ({ title: t.title, before: t.before, after: t.after })),
    strongest,
    weakest,
    recurringMistakes: i.recurringMistakes.slice(0, 3),
    nextWeek: { topics: i.nextWeekTopics, lessonsBooked: i.nextWeekBooked },
    tip,
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Plain email body. No adverts, no tracking pixels.
export function reportEmail(r: WeeklyReport, forAdult: boolean) {
  const who = forAdult ? "Your" : `${r.firstName}'s`;
  const subject = `${who} Markwise week: ${r.attendance.attended} of ${r.attendance.booked} lessons`;
  const score = (n: number | null) => (n === null ? "new" : `${n}`);
  const lines = [
    `${who} week starting ${r.weekStart}`,
    "",
    `Lessons: ${r.attendance.attended} of ${r.attendance.booked} booked, ${r.attendance.minutes} minutes in total.`,
    "",
    r.topics.length ? "Topics practised (mastery out of 100, before → after):" : "No topics practised this week.",
    ...r.topics.map((t) => `- ${t.title}: ${score(t.before)} → ${score(t.after)}`),
    "",
    r.strongest.length ? `Strongest: ${r.strongest.join(", ")}.` : "",
    r.weakest.length ? `Needs most work: ${r.weakest.join(", ")}.` : "",
    r.recurringMistakes.length ? `Mistakes that keep coming back: ${r.recurringMistakes.join("; ")}.` : "",
    "",
    r.nextWeek.topics.length ? `Next week: ${r.nextWeek.topics.join(", ")} (${r.nextWeek.lessonsBooked} lessons booked).` : "",
    "",
    `One thing to try: ${r.tip}`,
    "",
    "Scores are checked against verified solutions but the tutor can still make mistakes. Use the report-a-mistake button if something looks wrong.",
  ].filter((l, idx, all) => l !== "" || all[idx - 1] !== "");
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#0f172a">${lines
    .map((l) => (l ? `<p style="margin:0 0 8px">${esc(l)}</p>` : ""))
    .join("")}</div>`;
  return { subject, text: lines.join("\n"), html };
}
