import { describe, expect, it } from "vitest";
import {
  buildDecision,
  defaultPolicy,
  effectiveStatusForMode,
  statusFromScore
} from "../index.js";

describe("score engine", () => {
  it("maps thresholds to statuses", () => {
    expect(statusFromScore(10, defaultPolicy.thresholds)).toBe("approved");
    expect(statusFromScore(45, defaultPolicy.thresholds)).toBe("warn");
    expect(statusFromScore(61, defaultPolicy.thresholds)).toBe("review");
    expect(statusFromScore(90, defaultPolicy.thresholds)).toBe("blocked");
  });

  it("downgrades blocking status in warn mode", () => {
    expect(effectiveStatusForMode("blocked", "warn")).toBe("warn");
  });

  it("always approves in observation mode", () => {
    const decision = buildDecision(
      "artifact-1",
      {
        vulnerabilities: 100,
        supplyChain: 50,
        provenance: 50,
        freshness: 30,
        maintenance: 20,
        reputation: 10,
        hygiene: 10
      },
      [{ code: "critical", message: "critical vulnerability", blocking: true }],
      defaultPolicy,
      "observation"
    );

    expect(decision.status).toBe("blocked");
    expect(decision.effectiveStatus).toBe("approved");
  });
});

