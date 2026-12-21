import { describe, expect, it } from "vitest";
import { londonDate, londonToUtc, upcomingStarts } from "../time";

describe("londonToUtc", () => {
  it("handles winter and summer time", () => {
    expect(londonToUtc("2026-12-21", "17:00").toISOString()).toBe("2026-12-21T17:00:00.000Z");
    expect(londonToUtc("2027-06-14", "17:00").toISOString()).toBe("2027-06-14T16:00:00.000Z");
  });
  it("handles the day the clocks go forward", () => {
    expect(londonToUtc("2027-03-28", "09:30").toISOString()).toBe("2027-03-28T08:30:00.000Z");
  });
});

describe("upcomingStarts", () => {
  it("books the next 7 days of slots in UK time", () => {
    const now = new Date("2026-12-21T12:00:00Z"); // Monday
    expect(londonDate(now)).toEqual({ date: "2026-12-21", weekday: 1 });
    const starts = upcomingStarts(
      [
        { scheduleId: "mon", dayOfWeek: 1, startTime: "17:00:00", durationMinutes: 25 },
        { scheduleId: "mon-am", dayOfWeek: 1, startTime: "09:00", durationMinutes: 25 },
        { scheduleId: "wed", dayOfWeek: 3, startTime: "16:30", durationMinutes: 25 },
      ],
      now,
    );
    expect(starts.map((s) => `${s.scheduleId} ${s.startsAt.toISOString()}`)).toEqual([
      "mon 2026-12-21T17:00:00.000Z",
      "wed 2026-12-23T16:30:00.000Z",
    ]); // this morning's 9am has passed, and next Monday is outside the 7 days
  });
});
