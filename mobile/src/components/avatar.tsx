import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import type { Look } from "@/lib/types";

// The same stylised 2D tutor as the website, drawn on the phone: clearly not a
// real person, no video, no per-minute cost. It blinks, bobs gently, nods when
// the learner finishes speaking, and opens its mouth with the tutor's voice.

function headPath(shape: Look["shape"]) {
  switch (shape) {
    case "square":
      return "M45 45 h110 a20 20 0 0 1 20 20 v80 a20 20 0 0 1 -20 20 h-110 a20 20 0 0 1 -20 -20 v-80 a20 20 0 0 1 20 -20 z";
    case "hexagon":
      return "M100 25 L168 63 L168 140 L100 178 L32 140 L32 63 Z";
    case "drop":
      return "M100 22 C140 70 172 100 172 130 A72 52 0 0 1 28 130 C28 100 60 70 100 22 Z";
    case "pill":
      return "M60 30 h80 a40 40 0 0 1 40 40 v60 a40 40 0 0 1 -40 40 h-80 a40 40 0 0 1 -40 -40 v-60 a40 40 0 0 1 40 -40 z";
    case "leaf":
      return "M100 25 C165 35 178 105 150 150 C125 180 75 180 50 150 C22 105 35 35 100 25 Z";
    default:
      return "M100 30 a72 70 0 1 0 0.01 0 z";
  }
}

function Ears({ ears, skin, accent }: Pick<Look, "ears" | "skin" | "accent">) {
  switch (ears) {
    case "tufts":
      return <Path d="M42 62 L36 20 L70 46 Z M158 62 L164 20 L130 46 Z" fill={skin} />;
    case "pointed":
      return (
        <G>
          <Path d="M40 70 L46 18 L86 48 Z M160 70 L154 18 L114 48 Z" fill={skin} />
          <Path d="M50 60 L53 32 L74 48 Z M150 60 L147 32 L126 48 Z" fill={accent} />
        </G>
      );
    case "round":
      return (
        <G>
          <Circle cx="45" cy="45" r="22" fill={skin} />
          <Circle cx="155" cy="45" r="22" fill={skin} />
          <Circle cx="45" cy="45" r="11" fill={accent} />
          <Circle cx="155" cy="45" r="11" fill={accent} />
        </G>
      );
    case "tall":
      return <Path d="M44 72 L40 8 L88 44 Z M156 72 L160 8 L112 44 Z" fill={skin} />;
    case "long":
      return (
        <G>
          <Ellipse cx="72" cy="22" rx="14" ry="38" fill={skin} />
          <Ellipse cx="128" cy="22" rx="14" ry="38" fill={skin} />
          <Ellipse cx="72" cy="24" rx="7" ry="28" fill={accent} />
          <Ellipse cx="128" cy="24" rx="7" ry="28" fill={accent} />
        </G>
      );
    default:
      return null;
  }
}

export const FALLBACK_LOOK: Look = { shape: "circle", ears: "none", skin: "#4F46E5", accent: "#C7D2FE", eye: "#FFFFFF" };

export function TutorAvatar({
  look,
  level = 0,
  nodKey = 0,
  size = 200,
  label,
}: {
  look: Look;
  level?: number; // loudness of the tutor's voice, 0 to 1
  nodKey?: number;
  size?: number;
  label: string;
}) {
  const friendly = look.ears !== "none";
  const [blink, setBlink] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [bob] = useState(() => new Animated.Value(0));
  const [nod] = useState(() => new Animated.Value(0));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    let t: ReturnType<typeof setTimeout>;
    const schedule = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 120);
        schedule();
      }, 2500 + Math.random() * 3500);
    };
    schedule();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1400, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [reduceMotion, bob]);

  useEffect(() => {
    if (!nodKey || reduceMotion) return;
    Animated.sequence([
      Animated.timing(nod, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(nod, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [nodKey, reduceMotion, nod]);

  const open = Math.max(0, Math.min(1, level));
  const translateY = Animated.add(
    bob.interpolate({ inputRange: [0, 1], outputRange: [-1.5, 1.5] }),
    nod.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }),
  );

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Animated.View style={{ transform: [{ translateY }] }}>
        <Svg viewBox="0 0 200 200" width={size} height={size}>
          <Ears ears={look.ears} skin={look.skin} accent={look.accent} />
          <Path d={headPath(look.shape)} fill={look.skin} />
          {friendly ? <Ellipse cx="100" cy="128" rx="48" ry="36" fill={look.accent} /> : null}
          {!friendly ? <Path d={headPath(look.shape)} fill="none" stroke={look.accent} strokeWidth="4" opacity="0.5" /> : null}
          <G>
            <Ellipse cx="74" cy="100" rx="9" ry={blink ? 1.2 : 11} fill={look.eye} />
            <Ellipse cx="126" cy="100" rx="9" ry={blink ? 1.2 : 11} fill={look.eye} />
            {!blink ? <Circle cx="77" cy="96" r="3" fill={friendly ? "#fff" : look.skin} /> : null}
            {!blink ? <Circle cx="129" cy="96" r="3" fill={friendly ? "#fff" : look.skin} /> : null}
          </G>
          {friendly ? <Ellipse cx="100" cy="118" rx="7" ry="5" fill={look.eye} /> : null}
          <Ellipse cx="100" cy="140" rx={14 - open * 3} ry={2 + open * 14} fill={friendly ? "#5B2A2A" : look.accent} />
        </Svg>
      </Animated.View>
    </View>
  );
}
