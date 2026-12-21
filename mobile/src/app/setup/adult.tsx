import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Choice, Field, Loading, Notice, Screen, Tick } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { openPrivacy, openTerms } from "@/lib/legal";
import { useSession } from "@/lib/session";
import type { Catalogue, Course } from "@/lib/types";

const LENGTHS = [20, 30, 45, 60];

export default function AdultSetup() {
  const { refresh } = useSession();
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [name, setName] = useState("");
  const [course, setCourse] = useState<Course | null>(null);
  const [tier, setTier] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [goal, setGoal] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Catalogue>("/api/v1/catalogue").then(setCatalogue, (e) => setError(errorText(e)));
  }, []);
  if (!catalogue && !error) return <Loading />;

  const stage = catalogue?.stages.find((s) => s.account_model === "self");
  const courses = (catalogue?.courses ?? []).filter((c) => stage?.allowed_course_stages.includes(c.stage_code));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/account", {
        json: {
          kind: "adult",
          first_name: name.trim(),
          adult,
          terms,
          course_id: course?.id,
          tier: tier ?? undefined,
          target_grade: target ?? undefined,
          goal: goal.trim() || undefined,
          lesson_minutes: minutes,
        },
      });
      await refresh();
      router.replace("/");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="About you">
      {!stage ? <Notice tone="info">Lessons for adult learners aren&apos;t open yet. We&apos;ll email you when they are.</Notice> : null}
      <Field label="Your first name" value={name} onChangeText={setName} autoComplete="given-name" />
      {courses.length ? (
        <Choice
          label="Course"
          options={courses.map((c) => ({ value: c.id, label: c.name }))}
          value={course?.id ?? null}
          onChange={(id) => {
            setCourse(courses.find((c) => c.id === id) ?? null);
            setTier(null);
            setTarget(null);
          }}
        />
      ) : null}
      {course?.tiers.length ? (
        <Choice label="Tier" options={course.tiers.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} value={tier} onChange={setTier} />
      ) : null}
      {course?.grades.length ? (
        <Choice label="Target grade" options={course.grades.map((g) => ({ value: g, label: g }))} value={target} onChange={setTarget} />
      ) : null}
      <Field label="Your goal (optional)" value={goal} onChangeText={setGoal} maxLength={200} placeholder="For example, pass my resit in June" />
      <Choice label="Lesson length" options={LENGTHS.map((m) => ({ value: m, label: `${m} min` }))} value={minutes} onChange={setMinutes} />
      <Tick label="I'm 18 or over." value={adult} onChange={setAdult} />
      <Tick label="I accept the terms and the privacy notice." value={terms} onChange={setTerms} />
      <Button label="Read the terms" variant="secondary" onPress={openTerms} />
      <Button label="Read the privacy notice" variant="secondary" onPress={openPrivacy} />
      {error ? <Notice>{error}</Notice> : null}
      <Button
        label="Continue"
        onPress={submit}
        busy={busy}
        disabled={!stage || !name.trim() || !course || (course.tiers.length > 0 && !tier) || !adult || !terms}
      />
    </Screen>
  );
}
