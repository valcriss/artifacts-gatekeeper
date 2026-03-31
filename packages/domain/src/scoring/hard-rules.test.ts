import { describe, expect, it } from "vitest";
import { buildHardBlockingReasons } from "../index.js";

describe("buildHardBlockingReasons", () => {
  it("adds a critical vulnerability reason", () => {
    const reasons = buildHardBlockingReasons(
      { vulnerabilities: 95, malicious: false, quarantined: false },
      []
    );
    expect(reasons.some((reason) => reason.code === "critical-vulnerability")).toBe(true);
  });

  it("adds a malicious reason when flagged", () => {
    const reasons = buildHardBlockingReasons(
      { vulnerabilities: 10, malicious: true, quarantined: false },
      []
    );
    expect(reasons.some((reason) => reason.code === "artifact-malicious")).toBe(true);
  });

  it("keeps original reasons when nothing blocks", () => {
    const reasons = buildHardBlockingReasons(
      { vulnerabilities: 10, malicious: false, quarantined: false },
      [{ code: "info", message: "informational", blocking: false }]
    );
    expect(reasons).toHaveLength(1);
  });
});

