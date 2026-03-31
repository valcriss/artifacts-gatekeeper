import { describe, expect, it, vi } from "vitest";
import { SearchArtifactsUseCase } from "./search-artifacts-use-case.js";

describe("SearchArtifactsUseCase", () => {
  it("maps latest-decision projections into stable list DTOs", async () => {
    const searchPageLatestState = vi.fn(async () => ({
      items: [
        {
          id: "artifact-1",
          catalogKey: "python:requests:2.32.3",
          displayName: "requests 2.32.3 / wheel",
          requestedVersionOrTag: "2.32.3",
          resolvedVersionOrDigest: "requests-2.32.3-py3-none-any.whl",
          identifier: {
            type: "python" as const,
            name: "requests",
            version: "2.32.3"
          },
          metadataSummary: {
            ecosystem: "python",
            version: "2.32.3",
            immutableDigest: null,
            selectedFile: "requests-2.32.3-py3-none-any.whl",
            selectedKind: "wheel",
            runtime: "3.11",
            platform: "linux-x86_64",
            yankedFiles: 0
          },
          analysisSummary: {
            source: "analysis",
            effectiveStatus: "approved",
            topReasons: [],
            scanStatus: "completed",
            scanner: "trivy",
            resolvedVersion: "2.32.3",
            vulnerabilities: null,
            unavailableReason: null,
            quarantined: false
          },
          decision: {
            artifactId: "artifact-1",
            status: "approved" as const,
            effectiveStatus: "approved" as const,
            mode: "observation" as const,
            score: 12,
            breakdown: {
              vulnerabilities: 2,
              supplyChain: 2,
              provenance: 2,
              freshness: 2,
              maintenance: 1,
              reputation: 1,
              hygiene: 2
            },
            reasons: [],
            source: "analysis" as const
          }
        }
      ],
      total: 1,
      page: 2,
      limit: 10
    }));
    const useCase = new SearchArtifactsUseCase({
      searchPageLatestState,
      findById: vi.fn(),
      findByCatalogKey: vi.fn(),
      save: vi.fn(),
      search: vi.fn(),
      searchPage: vi.fn(),
      searchPageWithLatestDecision: vi.fn(),
      listLatestStates: vi.fn(),
      listWithLatestDecision: vi.fn()
    } as never);

    const result = await useCase.execute({
      type: "python",
      minScore: 10,
      maxScore: 50,
      page: 2,
      limit: 10
    });

    expect(result.page).toBe(2);
    expect(result.items[0]?.displayName).toBe("requests 2.32.3 / wheel");
    expect(result.items[0]?.metadataSummary.selectedFile).toBe(
      "requests-2.32.3-py3-none-any.whl"
    );
    expect(result.items[0]?.analysisSummary.scanStatus).toBe("completed");
    expect(result.items[0]?.decision?.source).toBe("analysis");
    expect(searchPageLatestState).toHaveBeenCalledWith({
      type: "python",
      minScore: 10,
      maxScore: 50,
      page: 2,
      limit: 10
    });
  });
});
