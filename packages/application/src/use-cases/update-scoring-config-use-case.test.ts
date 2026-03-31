import { describe, expect, it, vi } from "vitest";
import { UpdateScoringConfigUseCase } from "./update-scoring-config-use-case.js";

describe("UpdateScoringConfigUseCase", () => {
  it("persists the policy and writes an audit log", async () => {
    const scoringConfigs = {
      save: vi.fn(async (policy) => ({
        version: 2,
        createdBy: "admin@gatekeeper.local",
        createdAt: "2026-03-31T00:00:00.000Z",
        policy
      }))
    };
    const scheduler = { enqueue: vi.fn(async () => undefined) };
    const currentUser = {
      getCurrentUser: vi.fn(async () => ({
        email: "admin@gatekeeper.local",
        role: "admin" as const
      }))
    };
    const auditLogs = { record: vi.fn(async () => undefined) };
    const useCase = new UpdateScoringConfigUseCase(
      scoringConfigs as never,
      currentUser,
      auditLogs,
      scheduler
    );
    const policy = {
      weights: {
        vulnerabilities: 20,
        supplyChain: 20,
        provenance: 20,
        freshness: 10,
        maintenance: 10,
        reputation: 10,
        hygiene: 10
      },
      thresholds: { warn: 40, review: 60, block: 80 }
    };

    const result = await useCase.execute(policy);

    expect(scoringConfigs.save).toHaveBeenCalledWith(policy, "admin@gatekeeper.local");
    expect(auditLogs.record).toHaveBeenCalledOnce();
    expect(scheduler.enqueue).toHaveBeenCalledWith("rescore-artifact", { policyVersion: "latest" });
    expect(result).toEqual({
      version: 2,
      createdBy: "admin@gatekeeper.local",
      createdAt: "2026-03-31T00:00:00.000Z",
      weights: policy.weights,
      thresholds: policy.thresholds
    });
  });
});
