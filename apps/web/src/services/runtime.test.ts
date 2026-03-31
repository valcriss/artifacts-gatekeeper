import { describe, expect, it } from "vitest";
import { isDemoLoginEnabled } from "./runtime";

describe("isDemoLoginEnabled", () => {
  it("disables demo login outside development", () => {
    expect(isDemoLoginEnabled("true", false)).toBe(false);
  });

  it("requires an explicit true flag in development", () => {
    expect(isDemoLoginEnabled(undefined, true)).toBe(false);
    expect(isDemoLoginEnabled("false", true)).toBe(false);
    expect(isDemoLoginEnabled("true", true)).toBe(true);
  });
});
