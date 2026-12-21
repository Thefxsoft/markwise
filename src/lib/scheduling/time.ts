// UK-time helpers for lesson schedules. Pure functions, no database.

export const TZ = "Europe/London";

const parts = (d: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;

// The UK calendar date (YYYY-MM-DD) and weekday (0 = Sunday) of an instant.
export function londonDate(d: Date) {
  const p = parts(d);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, weekday };
}

// The instant of a UK wall-clock time ("HH:MM") on a UK date, through BST changes.
export function londonToUtc(date: string, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  const guess = new Date(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  // London is UTC or UTC+1: correct the guess by the offset at that moment.
  const p = parts(guess);
  const shownAsUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (shownAsUtc - guess.getTime()));
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type Slot = { scheduleId: string; dayOfWeek: number; startTime: string; durationMinutes: number };

// Every lesson start for these weekly slots in the next `days` days, from now.
export function upcomingStarts(slots: Slot[], now: Date, days = 7) {
  const today = londonDate(now);
  const out: { scheduleId: string; startsAt: Date; durationMinutes: number }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today.date, i);
    const weekday = (today.weekday + i) % 7;
    for (const s of slots) {
      if (s.dayOfWeek !== weekday) continue;
      const startsAt = londonToUtc(date, s.startTime.slice(0, 5));
      if (startsAt > now) out.push({ scheduleId: s.scheduleId, startsAt, durationMinutes: s.durationMinutes });
    }
  }
  return out.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

// "Mon 5:00pm"-style label in UK time.
export function londonLabel(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
