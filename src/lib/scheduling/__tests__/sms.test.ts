import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { normaliseUkMobile } from "../sms";

describe("normaliseUkMobile", () => {
  it("accepts UK mobiles in common forms", () => {
    expect(normaliseUkMobile("07700 900123")).toBe("+447700900123");
    expect(normaliseUkMobile("+44 7700 900123")).toBe("+447700900123");
    expect(normaliseUkMobile("0044-7700-900123")).toBe("+447700900123");
  });
  it("rejects landlines and short numbers", () => {
    expect(normaliseUkMobile("020 7946 0000")).toBeNull();
    expect(normaliseUkMobile("07700")).toBeNull();
  });
});
