"use client";
import { useEffect, useRef } from "react";

// A stylised 2D tutor drawn on the device: clearly not a real person, no video,
// no per-minute cost. It blinks, nods when the learner finishes speaking, and
// moves its mouth with the loudness of the tutor's audio.

export type Look = {
  shape: "round" | "circle" | "square" | "hexagon" | "drop" | "pill" | "leaf";
  ears: "tufts" | "pointed" | "round" | "tall" | "long" | "none";
  skin: string;
  accent: string;
  eye: string;
};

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
      return <path d="M42 62 L36 20 L70 46 Z M158 62 L164 20 L130 46 Z" fill={skin} />;
    case "pointed":
      return (
        <g>
          <path d="M40 70 L46 18 L86 48 Z M160 70 L154 18 L114 48 Z" fill={skin} />
          <path d="M50 60 L53 32 L74 48 Z M150 60 L147 32 L126 48 Z" fill={accent} />
        </g>
      );
    case "round":
      return (
        <g>
          <circle cx="45" cy="45" r="22" fill={skin} />
          <circle cx="155" cy="45" r="22" fill={skin} />
          <circle cx="45" cy="45" r="11" fill={accent} />
          <circle cx="155" cy="45" r="11" fill={accent} />
        </g>
      );
    case "tall":
      return <path d="M44 72 L40 8 L88 44 Z M156 72 L160 8 L112 44 Z" fill={skin} />;
    case "long":
      return (
        <g>
          <ellipse cx="72" cy="22" rx="14" ry="38" fill={skin} />
          <ellipse cx="128" cy="22" rx="14" ry="38" fill={skin} />
          <ellipse cx="72" cy="24" rx="7" ry="28" fill={accent} />
          <ellipse cx="128" cy="24" rx="7" ry="28" fill={accent} />
        </g>
      );
    default:
      return null;
  }
}

export function TutorAvatar({
  look,
  analyser,
  nodKey = 0,
  size = 200,
  label,
}: {
  look: Look;
  analyser?: AnalyserNode | null;
  nodKey?: number;
  size?: number;
  label: string;
}) {
  const mouth = useRef<SVGEllipseElement>(null);
  const eyes = useRef<SVGGElement>(null);
  const head = useRef<SVGGElement>(null);
  const friendly = look.ears !== "none";

  // Lip-sync and blinking, drawn straight to the SVG to avoid re-rendering.
  useEffect(() => {
    let frame = 0;
    let open = 0;
    let nextBlink = performance.now() + 2000 + Math.random() * 3000;
    const data = new Uint8Array(analyser?.fftSize ?? 0);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const tick = (t: number) => {
      let level = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        level = Math.min(1, Math.sqrt(sum / data.length) * 4);
      }
      open += (level - open) * 0.35;
      mouth.current?.setAttribute("ry", String(2 + open * 14));
      mouth.current?.setAttribute("rx", String(14 - open * 3));

      if (!reduceMotion && t > nextBlink) {
        eyes.current?.setAttribute("transform", "translate(0 118) scale(1 0.1) translate(0 -118)");
        setTimeout(() => eyes.current?.setAttribute("transform", ""), 120);
        nextBlink = t + 2500 + Math.random() * 3500;
      }
      if (!reduceMotion) head.current?.setAttribute("transform", `translate(0 ${Math.sin(t / 900) * 1.5})`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={label}>
      <g key={nodKey} className="tutor-nod" style={{ transformOrigin: "100px 170px" }}>
        <g ref={head}>
          <Ears ears={look.ears} skin={look.skin} accent={look.accent} />
          <path d={headPath(look.shape)} fill={look.skin} />
          {friendly && <ellipse cx="100" cy="128" rx="48" ry="36" fill={look.accent} />}
          {!friendly && <path d={headPath(look.shape)} fill="none" stroke={look.accent} strokeWidth="4" opacity="0.5" />}
          <g ref={eyes}>
            <ellipse cx="74" cy="100" rx="9" ry="11" fill={look.eye} />
            <ellipse cx="126" cy="100" rx="9" ry="11" fill={look.eye} />
            <circle cx="77" cy="96" r="3" fill={friendly ? "#fff" : look.skin} />
            <circle cx="129" cy="96" r="3" fill={friendly ? "#fff" : look.skin} />
          </g>
          {friendly && <ellipse cx="100" cy="118" rx="7" ry="5" fill={look.eye} />}
          <ellipse ref={mouth} cx="100" cy="140" rx="14" ry="2" fill={friendly ? "#5B2A2A" : look.accent} />
        </g>
      </g>
    </svg>
  );
}
