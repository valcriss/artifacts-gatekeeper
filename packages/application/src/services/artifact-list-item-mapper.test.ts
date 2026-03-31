import { describe, expect, it } from "vitest";
import { toArtifactListItemDto } from "./artifact-list-item-mapper.js";

describe("toArtifactListItemDto", () => {
  it("uses docker summary requested tag and analysis digest when identifier is partial", () => {
    const dto = toArtifactListItemDto(
      {
        id: "docker-1",
        catalogKey: "docker:library/nginx",
        identifier: { type: "docker", name: "library/nginx" },
        metadata: {
          docker: { requestedTag: "stable" },
          latestAnalysisSummary: { resolvedDigest: "sha256:abc", status: "pending" }
        }
      },
      null
    );

    expect(dto.displayName).toBe("library/nginx:stable");
    expect(dto.requestedVersionOrTag).toBe("stable");
    expect(dto.resolvedVersionOrDigest).toBe("sha256:abc");
    expect(dto.analysisSummary.source).toBe("analysis-pending");
  });

  it("keeps blocked reasons only when the current decision is blocked", () => {
    const artifact = {
      id: "npm-1",
      catalogKey: "npm:lodash:4.17.21",
      identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
      metadata: {
        latestAnalysisSummary: {
          status: "completed",
          resolvedVersion: "4.17.21",
          quarantined: true
        }
      }
    };

    const blocked = toArtifactListItemDto(artifact, {
      artifactId: "npm-1",
      status: "blocked",
      effectiveStatus: "blocked",
      mode: "enforce",
      score: 99,
      source: "analysis",
      breakdown: {
        vulnerabilities: 50,
        supplyChain: 20,
        provenance: 10,
        freshness: 5,
        maintenance: 5,
        reputation: 5,
        hygiene: 4
      },
      reasons: [
        { code: "critical-vulnerability", message: "Critical issue", blocking: true },
        { code: "low-hygiene", message: "Missing metadata", blocking: false }
      ]
    });

    const warned = toArtifactListItemDto(artifact, {
      ...blocked.decision!,
      status: "warn",
      effectiveStatus: "warn"
    });

    expect(blocked.analysisSummary.whyBlocked).toHaveLength(1);
    expect(blocked.analysisSummary.whyBlocked?.[0]?.code).toBe("critical-vulnerability");
    expect(warned.analysisSummary.whyBlocked).toEqual([]);
    expect(warned.analysisSummary.quarantined).toBe(true);
  });
});
