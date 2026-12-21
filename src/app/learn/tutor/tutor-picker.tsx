"use client";
import { useActionState, useRef, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { audioContext, makeAnalyser, playMp3 } from "@/components/tutor/audio";
import { TutorAvatar, type Look } from "@/components/tutor/avatar";
import { Field, Notice, Select } from "@/components/ui";
import { saveTutor } from "./actions";

type Props = {
  characters: { code: string; name: string; look: Look }[];
  voices: { code: string; label: string }[];
  names: string[];
  current: { character: string | null; voice: string | null; name: string | null };
};

export function TutorPicker({ characters, voices, names, current }: Props) {
  const [state, action] = useActionState(saveTutor, undefined);
  const [character, setCharacter] = useState(current.character ?? characters[0]?.code ?? "");
  const [voice, setVoice] = useState(current.voice ?? voices[0]?.code ?? "");
  const [name, setName] = useState(current.name ?? names[0] ?? "");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const playing = useRef(false);
  const chosen = characters.find((c) => c.code === character);

  async function hear(code: string) {
    if (playing.current) return;
    playing.current = true;
    setSampleError(null);
    audioContext();
    try {
      const res = await fetch(`/api/v1/voices/${code}/sample?name=${encodeURIComponent(name)}`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      const a = analyser ?? makeAnalyser();
      setAnalyser(a);
      await playMp3(body.audio, a);
    } catch (e) {
      setSampleError((e as Error).message || "Couldn't play that voice.");
    } finally {
      playing.current = false;
    }
  }

  return (
    <form action={action} className="space-y-6">
      {state?.error && <Notice>{state.error}</Notice>}
      {chosen && (
        <div className="flex flex-col items-center rounded-xl border border-slate-300 bg-white py-4">
          <TutorAvatar look={chosen.look} analyser={analyser} label={`${name}, your AI tutor`} size={180} />
          <p className="mt-1 text-lg font-semibold">{name}</p>
          <p className="text-sm text-slate-600">An AI tutor, not a real person</p>
        </div>
      )}

      <fieldset>
        <legend className="mb-2 text-base font-semibold">Pick a look</legend>
        <div className="grid grid-cols-3 gap-3">
          {characters.map((c) => (
            <label
              key={c.code}
              className={`flex cursor-pointer flex-col items-center rounded-xl border-2 bg-white p-2 ${character === c.code ? "border-indigo-700" : "border-slate-200"}`}
            >
              <input type="radio" name="tutor_character" value={c.code} checked={character === c.code} onChange={() => setCharacter(c.code)} className="sr-only" />
              <TutorAvatar look={c.look} size={72} label={c.name} />
              <span className="text-sm">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-base font-semibold">Pick a voice</legend>
        {sampleError && <Notice>{sampleError}</Notice>}
        <div className="space-y-2">
          {voices.map((v) => (
            <div key={v.code} className={`flex items-center gap-3 rounded-xl border-2 bg-white px-3 py-2 ${voice === v.code ? "border-indigo-700" : "border-slate-200"}`}>
              <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-3">
                <input type="radio" name="tutor_voice" value={v.code} checked={voice === v.code} onChange={() => setVoice(v.code)} className="h-5 w-5 accent-indigo-700" />
                <span className="text-base">{v.label}</span>
              </label>
              <button type="button" onClick={() => hear(v.code)} className="min-h-10 rounded-lg border border-slate-400 px-3 text-sm font-semibold">
                Hear it
              </button>
            </div>
          ))}
        </div>
      </fieldset>

      <Field label="Name your tutor">
        <Select name="tutor_name" value={name} onChange={(e) => setName(e.target.value)}>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </Field>

      <SubmitButton>Save my tutor</SubmitButton>
    </form>
  );
}
