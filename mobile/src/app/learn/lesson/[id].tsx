import type React from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FALLBACK_LOOK, TutorAvatar } from "@/components/avatar";
import { Scratchpad } from "@/components/scratchpad";
import { Button, Card, colours, Loading, Notice, P } from "@/components/ui";
import { api, ApiError, errorText } from "@/lib/api";
import { playTutorAudio, useTurnRecorder } from "@/lib/audio";
import { useSession } from "@/lib/session";
import type { Helpline, Turn, TurnResult } from "@/lib/types";

type Lesson = { id: string; status: string; summary: string | null; confidence: number | null };
type Phase = "idle" | "recording" | "thinking" | "speaking";
type VoiceReply = TurnResult & { learnerText: string; audio: string };

// The lesson room: the tutor takes the top half with captions always on; the
// bottom half is the working area and the chat. Voice by default, typing as
// the fallback.
export default function LessonRoom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const tutor = me && "learner" in me ? me.learner?.tutor : null;
  const tutorName = tutor?.name ?? "Your tutor";

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [voiceOn, setVoiceOn] = useState<boolean | null>(null);
  const [level, setLevel] = useState(0);
  const [nod, setNod] = useState(0);
  const [tab, setTab] = useState<"chat" | "working">("chat");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [helplines, setHelplines] = useState<Helpline[] | null>(null);
  const [reported, setReported] = useState(false);
  const recorder = useTurnRecorder();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const load = useCallback(
    () =>
      api<{ lesson: Lesson; turns: Turn[] }>(`/api/v1/lessons/${id}`).then(
        (r) => {
          setLesson(r.lesson);
          setTurns(r.turns);
        },
        (e) => setError(errorText(e)),
      ),
    [id],
  );

  useEffect(() => {
    load();
  }, [load]);

  // Stop the microphone if the learner leaves the screen.
  const { cancel } = recorder;
  useEffect(() => cancel, [cancel]);

  const ended = lesson ? lesson.status !== "in_progress" : false;
  const caption = [...turns].reverse().find((t) => t.speaker !== "learner")?.text ?? "";

  // 402: this month's voice hours are used up. Carry on by typing.
  const voiceError = (e: unknown) => {
    if (e instanceof ApiError && e.status === 402) setVoiceOn(false);
    setError(errorText(e));
  };

  const afterTurn = async (r: TurnResult) => {
    if (r.safeguarding) setHelplines(r.safeguarding.helplines);
    if (r.ended) await load();
  };

  const speakLatest = async () => {
    setPhase("speaking");
    try {
      const r = await api<{ audio: string }>(`/api/v1/lessons/${id}/speak`, { method: "POST" });
      await playTutorAudio(r.audio, setLevel);
    } catch (e) {
      voiceError(e);
    } finally {
      setPhase("idle");
    }
  };

  const startVoice = async () => {
    setVoiceOn(true);
    await speakLatest();
  };

  const toggleMic = async () => {
    setError(null);
    if (phase === "recording") {
      const { pcm, sampleRate } = await recorder.stop();
      setNod((n) => n + 1);
      setPhase("thinking");
      try {
        const r = await api<VoiceReply>(`/api/v1/lessons/${id}/voice`, {
          body: pcm,
          headers: { "Content-Type": "application/octet-stream", "X-Sample-Rate": String(sampleRate) },
        });
        setTurns((t) => [...t, { speaker: "learner", text: r.learnerText }, { speaker: r.safeguarding ? "system" : "tutor", text: r.tutorText }]);
        setPhase("speaking");
        await playTutorAudio(r.audio, setLevel);
        await afterTurn(r);
      } catch (e) {
        voiceError(e);
      } finally {
        setPhase("idle");
      }
      return;
    }
    try {
      await recorder.start();
      setPhase("recording");
    } catch (e) {
      setError(errorText(e));
      setVoiceOn(false);
    }
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    setTurns((t) => [...t, { speaker: "learner", text }]);
    setPhase("thinking");
    try {
      const r = await api<TurnResult>(`/api/v1/lessons/${id}/messages`, { json: { text } });
      setTurns((t) => [...t, { speaker: r.safeguarding ? "system" : "tutor", text: r.tutorText }]);
      if (voiceOn) await speakLatest();
      await afterTurn(r);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPhase("idle");
    }
  };

  const report = async () => {
    try {
      await api(`/api/v1/lessons/${id}/report`, { json: { note: "" } });
      setReported(true);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const end = async () => {
    recorder.cancel();
    try {
      await api(`/api/v1/lessons/${id}/end`, { method: "POST" });
    } finally {
      await load();
    }
  };

  if (!lesson && !error) return <Loading />;

  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* Top half: the tutor and live captions */}
        <View style={s.top}>
          <TutorAvatar look={tutor?.look ?? FALLBACK_LOOK} level={level} nodKey={nod} size={150} label={`${tutorName}, your AI tutor`} />
          <View
            accessibilityLiveRegion="polite"
            style={[s.caption, (helplines || lesson?.status === "stopped") && { borderColor: "#D97706", borderWidth: 2 }]}
          >
            <Text style={s.captionText}>{phase === "thinking" ? `${tutorName} is thinking…` : caption}</Text>
          </View>
        </View>

        {/* Bottom half: working area and chat */}
        <View style={s.bottom}>
          {ended ? (
            <WrapUp lessonId={id} lesson={lesson!} helplines={helplines} />
          ) : (
            <>
              <View style={s.tabs}>
                {(["chat", "working"] as const).map((t) => (
                  <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]}>
                    <Text style={[s.tabText, tab === t && { color: "#fff" }]}>{t === "chat" ? "Chat" : "Working"}</Text>
                  </Pressable>
                ))}
              </View>
              {tab === "chat" ? (
                <ScrollView ref={scroll} style={{ flex: 1 }} onContentSizeChange={() => scroll.current?.scrollToEnd()}>
                  {turns.map((t, i) => (
                    <Text key={i} style={[s.turn, t.speaker === "learner" && s.mine]}>
                      <Text style={{ fontWeight: "700" }}>{t.speaker === "learner" ? "You" : t.speaker === "tutor" ? tutorName : "Markwise"}: </Text>
                      {t.text}
                    </Text>
                  ))}
                </ScrollView>
              ) : (
                <ScrollView style={{ flex: 1 }}>
                  <Scratchpad />
                </ScrollView>
              )}
              {helplines ? <Helplines list={helplines} /> : null}
              {error ? <Notice>{error}</Notice> : null}
              {voiceOn === null ? (
                <View style={s.row}>
                  <Button label="Start with voice" onPress={startVoice} style={{ flex: 1 }} />
                  <Button label="Type instead" variant="secondary" onPress={() => setVoiceOn(false)} style={{ flex: 1 }} />
                </View>
              ) : (
                <View style={s.row}>
                  {voiceOn ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={phase === "recording" ? "Stop and send" : "Talk"}
                      onPress={toggleMic}
                      disabled={phase === "thinking" || phase === "speaking"}
                      style={[s.mic, phase === "recording" && { backgroundColor: colours.danger }, (phase === "thinking" || phase === "speaking") && { opacity: 0.5 }]}
                    >
                      <Text style={s.micText}>{phase === "recording" ? "Send" : "Talk"}</Text>
                    </Pressable>
                  ) : null}
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Or type here"
                    placeholderTextColor={colours.line}
                    maxLength={1000}
                    accessibilityLabel="Type your answer"
                    onSubmitEditing={sendText}
                    returnKeyType="send"
                    style={s.input}
                  />
                  <Button label="Send" onPress={sendText} disabled={!draft.trim() || phase === "thinking"} />
                </View>
              )}
              <View style={s.row}>
                <Button label={reported ? "Reported, thanks" : "Report a mistake"} variant="secondary" onPress={report} disabled={reported} style={{ flex: 1 }} />
                <Button label="End lesson" variant="secondary" onPress={end} style={{ flex: 1 }} />
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Helplines({ list }: { list: Helpline[] }) {
  return (
    <Card style={{ backgroundColor: colours.warnSoft }}>
      {list.map((h) => (
        <P key={h.name}>
          <Text style={{ fontWeight: "700" }}>{h.name}: </Text>
          {h.contact}. {h.note}
        </P>
      ))}
    </Card>
  );
}

function WrapUp({ lessonId, lesson, helplines }: { lessonId: string; lesson: Lesson; helplines: Helpline[] | null }) {
  const [confidence, setConfidence] = useState(lesson.confidence);
  const [error, setError] = useState<string | null>(null);
  const stopped = lesson.status === "stopped";

  const pick = async (n: number) => {
    setError(null);
    try {
      await api(`/api/v1/lessons/${lessonId}/confidence`, { json: { confidence: n } });
      setConfidence(n);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={{ gap: 12 }}>
      <P bold>{stopped ? "This lesson has stopped" : "Lesson finished"}</P>
      {helplines ? <Helplines list={helplines} /> : null}
      {lesson.summary && !stopped ? <P>{lesson.summary}</P> : null}
      {!stopped ? (
        <>
          <P bold>How confident do you feel about today&apos;s topics?</P>
          <View style={s.row}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ selected: confidence === n }}
                onPress={() => pick(n)}
                style={[s.score, confidence === n && { backgroundColor: colours.brand, borderColor: colours.brand }]}
              >
                <Text style={[s.scoreText, confidence === n && { color: "#fff" }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <P muted>1 is not at all, 5 is very confident.</P>
          {confidence ? <P style={{ color: colours.ok }}>Thanks, saved.</P> : null}
        </>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      <Button label="Back to home" onPress={() => router.replace("/learn")} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.bg },
  top: { flex: 1, alignItems: "center", justifyContent: "center", padding: 12, gap: 10, backgroundColor: colours.brandSoft },
  caption: { backgroundColor: "#fff", borderRadius: 12, padding: 12, alignSelf: "stretch", minHeight: 64 },
  captionText: { fontSize: 18, lineHeight: 25, color: colours.ink },
  bottom: { flex: 1, padding: 12, gap: 10 },
  tabs: { flexDirection: "row", gap: 8 },
  tab: { flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1.5, borderColor: colours.brand, alignItems: "center", justifyContent: "center" },
  tabOn: { backgroundColor: colours.brand },
  tabText: { fontSize: 16, fontWeight: "700", color: colours.brand },
  turn: { fontSize: 16, lineHeight: 23, color: colours.ink, paddingVertical: 4 },
  mine: { color: colours.muted },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  mic: { width: 64, height: 64, borderRadius: 32, backgroundColor: colours.brand, alignItems: "center", justifyContent: "center" },
  micText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  input: { flex: 1, minHeight: 52, borderWidth: 1.5, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 12, fontSize: 17, backgroundColor: "#fff", color: colours.ink },
  score: { width: 52, height: 52, borderRadius: 10, borderWidth: 1.5, borderColor: colours.line, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  scoreText: { fontSize: 20, fontWeight: "700", color: colours.ink },
});
