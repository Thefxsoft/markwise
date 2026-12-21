import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { api, errorText } from "@/lib/api";
import { DAYS, ukDay, whenLabel } from "@/lib/time";
import { Button, Card, Choice, Loading, Notice, P } from "./ui";

type Slot = { dayOfWeek: number; startTime: string };
type Booked = { id: string; scheduled_for: string; status: "scheduled" | "missed" };
type Schedule = { lessonMinutes: number; slots: Slot[]; upcoming: Booked[] };

// Monday first, as families plan their week.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
// The brief's default: three lessons a week.
const DEFAULT: Slot[] = [
  { dayOfWeek: 1, startTime: "17:00" },
  { dayOfWeek: 3, startTime: "17:00" },
  { dayOfWeek: 5, startTime: "17:00" },
];

function startTimes(minutes: number) {
  const out: string[] = [];
  for (let m = 6 * 60; m + minutes <= 22 * 60; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return out;
}
const pretty = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

// Weekly lesson times (UK time) and the lessons booked from them. Only the
// account holder can edit; a learner sees it read-only.
export function ScheduleEditor({ learnerId, editable }: { learnerId: string; editable: boolean }) {
  const [data, setData] = useState<Schedule | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<Schedule>(`/api/v1/learners/${learnerId}/schedule`).then(
        (s) => {
          setData(s);
          setSlots(s.slots.length ? s.slots : editable ? DEFAULT : []);
        },
        (e) => setError(errorText(e)),
      ),
    [learnerId, editable],
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!data && !error) return <Loading />;

  const times = startTimes(data?.lessonMinutes ?? 25);
  const toggleDay = (d: number) => {
    setSaved(false);
    setSlots((s) => (s.some((x) => x.dayOfWeek === d) ? s.filter((x) => x.dayOfWeek !== d) : [...s, { dayOfWeek: d, startTime: "17:00" }]));
  };
  const setTime = (d: number, t: string) => {
    setSaved(false);
    setSlots((s) => s.map((x) => (x.dayOfWeek === d ? { ...x, startTime: t } : x)));
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/v1/learners/${learnerId}/schedule`, { method: "PUT", json: { slots } });
      setSaved(true);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <P muted>
        {data?.lessonMinutes}-minute lessons, UK time, between 6am and 10pm. Reminders arrive 10 minutes before.
      </P>
      {editable ? (
        <>
          <Choice
            label="Lesson days"
            options={WEEK.map((d) => ({ value: d, label: DAYS[d].slice(0, 3) }))}
            value={null}
            onChange={toggleDay}
          />
          <P muted>Chosen: {WEEK.filter((d) => slots.some((s) => s.dayOfWeek === d)).map((d) => DAYS[d]).join(", ") || "none"}</P>
          {WEEK.filter((d) => slots.some((s) => s.dayOfWeek === d)).map((d) => (
            <Choice
              key={d}
              label={`${DAYS[d]} start time`}
              options={times.map((t) => ({ value: t, label: pretty(t) }))}
              value={slots.find((s) => s.dayOfWeek === d)!.startTime}
              onChange={(t) => setTime(d, t)}
            />
          ))}
          <Button label="Save schedule" onPress={save} busy={busy} disabled={!slots.length} />
          {saved ? <Notice tone="info">Saved. The next 7 days of lessons are booked.</Notice> : null}
        </>
      ) : (
        <P>
          {slots.length
            ? WEEK.filter((d) => slots.some((s) => s.dayOfWeek === d))
                .map((d) => `${DAYS[d]} ${pretty(slots.find((s) => s.dayOfWeek === d)!.startTime)}`)
                .join(", ")
            : "No lessons booked yet."}
        </P>
      )}
      {error ? <Notice>{error}</Notice> : null}
      <P bold>Booked lessons</P>
      {data?.upcoming.length ? (
        data.upcoming.map((l) => <BookedRow key={l.id} lesson={l} editable={editable} times={times} onMoved={load} />)
      ) : (
        <P muted>Nothing booked in the next 7 days.</P>
      )}
    </View>
  );
}

function BookedRow({ lesson, editable, times, onMoved }: { lesson: Booked; editable: boolean; times: string[]; onMoved: () => void }) {
  const [days, setDays] = useState<{ date: string; label: string }[] | null>(null);
  const moving = days !== null;
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Today to Sunday of the same week, UK time.
  const openMove = () => {
    const now = Date.now();
    const today = ukDay(new Date(now));
    const left = today.weekday === 0 ? 0 : 7 - today.weekday;
    const out: { date: string; label: string }[] = [];
    for (let i = 0; i <= left; i++) {
      const u = ukDay(new Date(now + i * 86_400_000));
      out.push({ date: u.date, label: i === 0 ? "Today" : DAYS[u.weekday] });
    }
    setDays(out);
  };

  const move = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/v1/lessons/${lesson.id}/move`, { json: { date: day, startTime: time } });
      setDays(null);
      onMoved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <P>
        {whenLabel(lesson.scheduled_for)}
        {lesson.status === "missed" ? " · missed" : ""}
      </P>
      {editable && lesson.status === "missed" && !moving ? (
        <Button label="Move this lesson" variant="secondary" onPress={openMove} />
      ) : null}
      {moving ? (
        <>
          <P muted>A missed lesson can be moved once, to later this week.</P>
          <Choice label="Day" options={(days ?? []).map((d) => ({ value: d.date, label: d.label }))} value={day} onChange={setDay} />
          <Choice label="Time" options={times.map((t) => ({ value: t, label: pretty(t) }))} value={time} onChange={setTime} />
          {error ? <Notice>{error}</Notice> : null}
          <Button label="Move lesson" onPress={move} busy={busy} disabled={!day || !time} />
        </>
      ) : null}
    </Card>
  );
}
