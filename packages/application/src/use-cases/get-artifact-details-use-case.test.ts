import { describe, expect, it, vi } from "vitest";
import { GetArtifactDetailsUseCase } from "./get-artifact-details-use-case.js";

describe("GetArtifactDetailsUseCase", () => {
  it("returns null when the artifact does not exist", async () => {
    const useCase = new GetArtifactDetailsUseCase(
      { findById: vi.fn(async () => null), save: vi.fn(), search: vi.fn(), findByCatalogKey: vi.fn() },
      { findLatestByArtifactId: vi.fn(), listByArtifactId: vi.fn(async () => []), save: vi.fn() },
      { listByArtifactId: vi.fn(async () => []) } as never,
      { listByArtifactId: vi.fn(async () => []) } as never,
      { listByArtifactId: vi.fn(async () => []) } as never,
      { listForTarget: vi.fn(async () => []) } as never,
      { listByArtifactId: vi.fn(async () => []) } as never
    );
    const result = await useCase.execute("missing");
    expect(result).toBeNull();
  });

  it("returns artifact and decision when found", async () => {
    const useCase = new GetArtifactDetailsUseCase(
      {
        findById: vi.fn(async () => ({
          id: "artifact-1",
          catalogKey: "npm:lodash:4.17.21",
          identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
          metadata: {}
        })),
        save: vi.fn(),
        search: vi.fn(),
        findByCatalogKey: vi.fn()
      },
      {
        findLatestByArtifactId: vi.fn(async () => ({
          artifactId: "artifact-1",
          status: "warn" as const,
          effectiveStatus: "warn" as const,
          mode: "warn" as const,
          score: 50,
          breakdown: {
            vulnerabilities: 10,
            supplyChain: 10,
            provenance: 10,
            freshness: 10,
            maintenance: 5,
            reputation: 3,
            hygiene: 2
          },
          reasons: [],
          source: "analysis" as const
        })),
        listByArtifactId: vi.fn(async () => []),
        save: vi.fn()
      },
      { listByArtifactId: vi.fn(async () => []) } as never,
      { listByArtifactId: vi.fn(async () => []) } as never,
      {
        listByArtifactId: vi.fn(async () => [
          {
            name: "requests-2.32.3-py3-none-any.whl",
            version: "2.32.3",
            kind: "wheel",
            platform: "any",
            requiresPython: ">=3.8",
            yanked: false
          }
        ])
      } as never,
      {
        listForTarget: vi.fn(async () => [
          {
            actorEmail: "admin@gatekeeper.local",
            action: "artifact.overridden",
            targetType: "artifact",
            targetId: "artifact-1",
            payload: { reason: "manual", status: "blocked" },
            createdAt: "2026-03-31T00:00:00.000Z"
          }
        ])
      } as never,
      {
        listByArtifactId: vi.fn(async () => [
          {
            artifactId: "artifact-1",
            status: "blocked",
            reason: "manual",
            createdBy: "admin@gatekeeper.local",
            createdAt: "2026-03-31T00:00:00.000Z"
          }
        ])
      } as never
    );
    const result = await useCase.execute("artifact-1");
    expect(result?.id).toBe("artifact-1");
    expect(result?.displayName).toBe("lodash@4.17.21");
    expect(result?.decision?.status).toBe("warn");
    expect(result?.artifactFiles).toHaveLength(1);
    expect(result?.overrideHistory).toHaveLength(1);
  });
});
