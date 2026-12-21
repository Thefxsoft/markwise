import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Choice, Field, Loading, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { Catalogue } from "@/lib/types";

const years = (min: number | null, max: number | null) =>
  min == null || max == null ? [] : Array.from({ length: max - min + 1 }, (_, i) => min + i);

// First name only: no surname, school, photo or date of birth.
export default function AddChild() {
  const { refresh } = useSession();
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [firstName, setFirstName] = useState("");
  const [stageCode, setStageCode] = useState<string | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [tier, setTier] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Catalogue>("/api/v1/catalogue").then(
      (c) => {
        setCatalogue(c);
        const stages = c.stages.filter((s) => s.account_model === "parent_holds");
        if (stages.length === 1) setStageCode(stages[0].code);
      },
      (e) => setError(errorText(e)),
    );
  }, []);
  if (!catalogue && !error) return <Loading />;

  const stages = (catalogue?.stages ?? []).filter((s) => s.account_model === "parent_holds");
  const stage = stages.find((s) => s.code === stageCode);
  const courses = (catalogue?.courses ?? []).filter((c) => stage?.allowed_course_stages.includes(c.stage_code));
  const course = courses.find((c) => c.id === courseId);
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/children", {
        json: {
          first_name: firstName.trim(),
          stage_code: stageCode,
          year_group: year,
          course_id: courseId,
          tier: tier ?? undefined,
          current_grade: current ?? undefined,
          target_grade: target ?? undefined,
          username: username.trim().toLowerCase(),
          pin,
          pin_confirm: pin2,
        },
      });
      await refresh();
      router.replace("/parent");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Add your child">
      <Field label="Child's first name" value={firstName} onChangeText={setFirstName} maxLength={40} autoComplete="off" />
      {stages.length > 1 ? (
        <Choice label="Stage" options={stages.map((s) => ({ value: s.code, label: s.name }))} value={stageCode} onChange={(v) => { setStageCode(v); setYear(null); setCourseId(null); }} />
      ) : null}
      {stage ? (
        <Choice label="Year group" options={years(stage.min_year, stage.max_year).map((y) => ({ value: y, label: `Year ${y}` }))} value={year} onChange={setYear} />
      ) : null}
      {courses.length ? (
        <Choice label="Subject and exam board" options={courses.map((c) => ({ value: c.id, label: c.name }))} value={courseId} onChange={(v) => { setCourseId(v); setTier(null); }} />
      ) : null}
      {course?.tiers.length ? (
        <Choice label="Tier" options={course.tiers.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} value={tier} onChange={setTier} />
      ) : null}
      {course?.grades.length ? (
        <>
          <Choice label="Current grade (if known)" options={course.grades.map((g) => ({ value: g, label: g }))} value={current} onChange={setCurrent} />
          <Choice label="Target grade" options={course.grades.map((g) => ({ value: g, label: g }))} value={target} onChange={setTarget} />
        </>
      ) : null}
      <P bold>Their login</P>
      <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} hint="3 to 24 letters or numbers. Avoid their full name." />
      <Field label="6-digit PIN" value={pin} onChangeText={(v) => setPin(digits(v))} keyboardType="number-pad" secureTextEntry maxLength={6} />
      <Field label="PIN again" value={pin2} onChangeText={(v) => setPin2(digits(v))} keyboardType="number-pad" secureTextEntry maxLength={6} />
      {error ? <Notice>{error}</Notice> : null}
      <Button
        label="Add child"
        onPress={submit}
        busy={busy}
        disabled={!firstName.trim() || !stage || !year || !course || (course.tiers.length > 0 && !tier) || !username.trim() || pin.length !== 6 || pin2.length !== 6}
      />
    </Screen>
  );
}
