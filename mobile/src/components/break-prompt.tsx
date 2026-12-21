import { useEffect, useRef, useState } from "react";
import { AppState, Modal, View } from "react-native";
import { useSession } from "@/lib/session";
import { Button, colours, P } from "./ui";

// After a stretch of continuous use (45 minutes, 20 for primary) the learner is
// asked to take a short break. Time away from the app for 10 minutes counts as
// a break. No streaks, no guilt: just a reminder.
const AWAY_RESETS_MS = 10 * 60_000;

export function BreakPrompt() {
  const { me } = useSession();
  const limit = me && (me.role === "student" || me.role === "adult") ? me.breakAfterMinutes : null;
  const [show, setShow] = useState(false);
  const since = useRef<number | null>(null);
  const awayAt = useRef<number | null>(null);

  useEffect(() => {
    if (!limit) return;
    since.current = Date.now();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        if (awayAt.current && Date.now() - awayAt.current >= AWAY_RESETS_MS) since.current = Date.now();
        awayAt.current = null;
      } else if (!awayAt.current) {
        awayAt.current = Date.now();
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active" && since.current && Date.now() - since.current >= limit * 60_000) setShow(true);
    }, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [limit]);

  if (!limit) return null;
  const ok = () => {
    since.current = Date.now();
    setShow(false);
  };
  return (
    <Modal visible={show} transparent animationType="fade" onRequestClose={ok}>
      <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "center", padding: 24 }}>
        <View accessibilityRole="alert" style={{ backgroundColor: colours.card, borderRadius: 16, padding: 20, gap: 12 }}>
          <P bold>Time for a break</P>
          <P>
            You&apos;ve been learning for {limit} minutes. Stand up, have a drink and rest your eyes for a few minutes. Your lesson will be
            here when you get back.
          </P>
          <Button label="OK" onPress={ok} />
        </View>
      </View>
    </Modal>
  );
}
