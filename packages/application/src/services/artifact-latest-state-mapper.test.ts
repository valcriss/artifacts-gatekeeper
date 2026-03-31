import { describe, expect, it } from "vitest";
import { toArtifactLatestStateDto } from "./artifact-latest-state-mapper.js";

describe("toArtifactLatestStateDto", () => {
  it("builds a reusable latest state for python artifacts", () => {
    const state = toArtifactLatestStateDto({
      artifact: {
        id: "py-1",
        catalogKey: "python:requests:2.32.3",
        identifier: { type: "python", name: "requests", version: "2.32.3" },
        metadata: {
          python: {
            selectedFile: "requests-2.32.3-py3-none-any.whl",
            selectedKind: "wheel",
            runtime: "3.11",
            platform: "linux-x86_64",
            yankedFiles: 0
          },
          latestAnalysisSummary: {
            status: "completed",
            scanner: "trivy",
            resolvedVersion: "2.32.3",
            vulnerabilities: { critical: 0, high: 1, medium: 0, low: 0 }
          }
        }
      },
      decision: {
        artifactId: "py-1",
        status: "review",
        effectiveStatus: "review",
        mode: "warn",
        score: 61,
        breakdown: {
          vulnerabilities: 20,
          supplyChain: 10,
          provenance: 10,
          freshness: 7,
          maintenance: 7,
          reputation: 4,
          hygiene: 3
        },
        reasons: [{ code: "needs-review", message: "Needs review", blocking: false }],
        source: "analysis"
      }
    });

    expect(state.displayName).toBe("requests 2.32.3 / wheel");
    expect(state.identifier.version).toBe("2.32.3");
    expect(state.requestedVersionOrTag).toBe("2.32.3");
    expect(state.resolvedVersionOrDigest).toBe("requests-2.32.3-py3-none-any.whl");
    expect(state.analysisSummary.scanStatus).toBe("completed");
    expect(state.metadataSummary.selectedKind).toBe("wheel");
  });

  it("keeps digest-aware docker identities and blocking hints", () => {
    const state = toArtifactLatestStateDto({
      artifact: {
        id: "docker-1",
        catalogKey: "docker:library/nginx:sha256:abc",
        identifier: {
          type: "docker",
          name: "library/nginx",
          tag: "latest",
          digest: "sha256:abc"
        },
        metadata: {
          docker: {
            requestedTag: "latest",
            mediaType: "application/vnd.oci.image.manifest.v1+json",
            manifestKind: "manifest",
            manifestCount: 1,
            platformCount: 1
          },
          latestAnalysisSummary: {
            status: "completed",
            scanner: "trivy",
            resolvedDigest: "sha256:abc",
            mediaType: "application/vnd.oci.image.manifest.v1+json",
            vulnerabilities: { critical: 1, high: 0, medium: 0, low: 0 }
          }
        }
      },
      decision: {
        artifactId: "docker-1",
        status: "blocked",
        effectiveStatus: "blocked",
        mode: "enforce",
        score: 92,
        breakdown: {
          vulnerabilities: 40,
          supplyChain: 15,
          provenance: 10,
          freshness: 10,
          maintenance: 7,
          reputation: 5,
          hygiene: 5
        },
        reasons: [{ code: "critical-vulnerability", message: "Critical vulnerability", blocking: true }],
        source: "analysis"
      }
    });

    expect(state.displayName).toBe("library/nginx:latest");
    expect(state.identifier.digest).toBe("sha256:abc");
    expect(state.resolvedVersionOrDigest).toBe("sha256:abc");
    expect(state.analysisSummary.whyBlocked).toEqual([
      { code: "critical-vulnerability", message: "Critical vulnerability", blocking: true }
    ]);
    expect(state.metadataSummary.mediaType).toBe("application/vnd.oci.image.manifest.v1+json");
  });
});
