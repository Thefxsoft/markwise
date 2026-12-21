import { describe, expect, it } from "vitest";
import { audioFormatFrom, estimateSpeechSeconds, pcmSeconds, speakable } from "../types";

describe("speakable", () => {
  it("reads maths aloud", () => {
    expect(speakable("**3/4** + 1/8")).toBe("3 over 4 + 1 over 8");
    expect(speakable("x^2 and y^3 and 2^5")).toBe("x squared and y cubed and 2 to the power 5");
    expect(speakable("6 × 7 and 9-4")).toBe("6 times 7 and 9 minus 4");
  });
  it("leaves negative numbers alone", () => {
    expect(speakable("It's -3 degrees")).toBe("It's -3 degrees");
  });
});

describe("timings", () => {
  it("measures 16 kHz PCM", () => {
    expect(pcmSeconds(Buffer.alloc(32_000))).toBe(1);
  });
  it("estimates speech length", () => {
    expect(estimateSpeechSeconds("one two three four five")).toBe(2);
    expect(estimateSpeechSeconds("")).toBe(0);
  });
});

describe("audioFormatFrom", () => {
  it("maps what each device sends", () => {
    expect(audioFormatFrom("application/octet-stream")).toBe("pcm16");
    expect(audioFormatFrom("audio/wav")).toBe("wav");
    expect(audioFormatFrom("audio/webm; codecs=opus")).toBe("webm_opus");
    expect(audioFormatFrom("audio/ogg")).toBe("ogg_opus");
    expect(audioFormatFrom("audio/mp4")).toBeNull();
    expect(audioFormatFrom(null)).toBeNull();
  });
});
