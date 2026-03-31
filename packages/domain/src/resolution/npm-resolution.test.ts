import { describe, expect, it } from "vitest";
import { resolveNpmVersion } from "../index.js";

describe("resolveNpmVersion", () => {
  const versions = ["1.0.0", "1.2.0", "2.0.0"];

  it("returns latest when no range is provided", () => {
    const result = resolveNpmVersion("left-pad", versions, "2.0.0");
    expect(result?.resolvedVersion).toBe("2.0.0");
    expect(result?.strategy).toBe("latest");
  });

  it("keeps pinned versions", () => {
    const result = resolveNpmVersion("left-pad", versions, "2.0.0", "1.2.0");
    expect(result?.resolvedVersion).toBe("1.2.0");
    expect(result?.strategy).toBe("pinned");
  });

  it("selects a compatible semver version", () => {
    const result = resolveNpmVersion("left-pad", versions, "2.0.0", "^1.0.0");
    expect(result?.resolvedVersion).toBe("1.2.0");
    expect(result?.strategy).toBe("compatible");
  });

  it("returns null when nothing matches", () => {
    const result = resolveNpmVersion("left-pad", versions, "2.0.0", "^3.0.0");
    expect(result).toBeNull();
  });
});

