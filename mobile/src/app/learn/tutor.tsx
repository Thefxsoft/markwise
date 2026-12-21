import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { TutorAvatar } from "@/components/avatar";
import { Button, Choice, colours, Loading, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { playTutorAudio } from "@/lib/audio";
import { useSession } from "@/lib/session";
import type { Look } from "@/lib/types";

type Options = {
  current: { character: string | null; voice: string | null; name: string | null };
  characters: { code: string; name: string; look: Look }[];
  voices: { code: string; label: string; gender: string }[];
  names: string[];
};

// Choose a character, a voice (with a sample) and a name. Can be changed any
// time; the learner profile stays the same.
export default function ChooseTutor() {
  const { refresh } = useSession();
  const [opts, setOpts] = useState<Options | null>(null);
  const [character, setCharacter] = useState<string | null>(null);
  const [voice, setVoice] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [sampling, setSampling] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Options>("/api/v1/tutor").then(
      (o) => {
        setOpts(o);
        setCharacter(o.current.character ?? o.characters[0]?.code ?? null);
        setVoice(o.current.voice ?? o.voices[0]?.code ?? null);
        setName(o.current.name ?? o.names[0] ?? null);
      },
      (e) => setError(errorText(e)),
    );
  }, []);
  if (!opts && !error) return <Loading />;
  const chosen = opts?.characters.find((c) => c.code === character);

  const sample = async (code: string) => {
    setSampling(code);
    setError(null);
    try {
      const r = await api<{ audio: string }>(`/api/v1/voices/${code}/sample?name=${encodeURIComponent(name ?? "")}`, { method: "POST" });
      await playTutorAudio(r.audio, setLevel);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSampling(null);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/v1/tutor", { method: "PUT", json: { tutor_character: character, tutor_voice: voice, tutor_name: name } });
      await refresh();
      router.replace("/learn");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Choose your tutor">
      {chosen ? (
        <View style={{ alignItems: "center" }}>
          <TutorAvatar look={chosen.look} level={level} size={170} label={`${name ?? "Your tutor"}, ${chosen.name}`} />
          <P muted>Your tutor is an AI, not a person.</P>
        </View>
      ) : null}
      <P bold>Character</P>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {opts?.characters.map((c) => (
          <Pressable
            key={c.code}
            accessibilityRole="radio"
            accessibilityState={{ selected: c.code === character }}
            accessibilityLabel={c.name}
            onPress={() => setCharacter(c.code)}
            style={{
              padding: 6,
              borderRadius: 14,
              borderWidth: 3,
              borderColor: c.code === character ? colours.brand : "transparent",
              backgroundColor: "#fff",
              alignItems: "center",
            }}
          >
            <TutorAvatar look={c.look} size={84} label={c.name} />
            <Text style={{ fontSize: 14, color: colours.ink }}>{c.name}</Text>
          </Pressable>
        ))}
      </View>
      <Choice label="Voice" options={(opts?.voices ?? []).map((v) => ({ value: v.code, label: v.label }))} value={voice} onChange={setVoice} />
      {voice ? <Button label={sampling ? "Playing…" : "Hear this voice"} variant="secondary" onPress={() => sample(voice)} busy={Boolean(sampling)} /> : null}
      <Choice label="Name" options={(opts?.names ?? []).map((n) => ({ value: n, label: n }))} value={name} onChange={setName} />
      {error ? <Notice>{error}</Notice> : null}
      <Button label="Save my tutor" onPress={save} busy={busy} disabled={!character || !voice || !name} />
    </Screen>
  );
}
