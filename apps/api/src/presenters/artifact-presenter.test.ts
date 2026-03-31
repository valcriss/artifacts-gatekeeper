import { describe, expect, it } from "vitest";
import { presentArtifact } from "./artifact-presenter.js";

describe("presentArtifact", () => {
  it("presents metadata and analysis summaries with a decision", () => {
    const result = presentArtifact(
      {
        id: "artifact-1",
        catalogKey: "npm:lodash:4.17.21",
        identifier: {
          type: "npm",
          name: "lodash",
          version: "4.17.21",
          digest: "sha256:abcd"
        },
        metadata: {
          latestAnalysisSummary: {
            status: "completed",
            scanner: "trivy",
            source: "trivy",
            resolvedVersion: "4.17.21",
            vulnerabilities: { critical: 1, high: 2, medium: 0, low: 0 },
            quarantined: false
          }
        }
      },
      {
        artifactId: "artifact-1",
        status: "warn",
        effectiveStatus: "warn",
        mode: "warn",
        score: 55,
        breakdown: {
          vulnerabilities: 20,
          supplyChain: 20,
          provenance: 5,
          freshness: 5,
          maintenance: 3,
          reputation: 1,
          hygiene: 1
        },
        reasons: [{ code: "warn", message: "warning", blocking: false }],
        source: "analysis"
      }
    );

    expect(result.metadataSummary.immutableDigest).toBe("sha256:abcd");
    expect(result.displayName).toBe("lodash@4.17.21");
    expect(result.requestedVersionOrTag).toBe("4.17.21");
    expect(result.analysisSummary.source).toBe("analysis");
    expect(result.analysisSummary.scanStatus).toBe("completed");
  });

  it("presents python metadata and blocking reasons", () => {
    const result = presentArtifact(
      {
        id: "artifact-python-1",
        catalogKey: "python:requests:2.32.3",
        identifier: {
          type: "python",
          name: "requests",
          version: "2.32.3"
        },
        metadata: {
          python: {
            selectedFile: "requests-2.32.3.tar.gz",
            selectedKind: "sdist",
            runtime: "3.11",
            platform: "linux-x86_64",
            yankedFiles: 1
          },
          latestAnalysisSummary: {
            status: "completed",
            scanner: "python-policy",
            source: "python-policy",
            resolvedVersion: "2.32.3",
            vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
            quarantined: false
          }
        }
      },
      {
        artifactId: "artifact-python-1",
        status: "blocked",
        effectiveStatus: "blocked",
        mode: "enforce",
        score: 82,
        breakdown: {
          vulnerabilities: 0,
          supplyChain: 55,
          provenance: 10,
          freshness: 5,
          maintenance: 5,
          reputation: 3,
          hygiene: 4
        },
        reasons: [{ code: "source-distribution-forbidden", message: "Only source distributions are compatible", blocking: true }],
        source: "analysis"
      }
    );

    expect(result.metadataSummary.selectedKind).toBe("sdist");
    expect(result.metadataSummary.yankedFiles).toBe(1);
    expect(result.resolvedVersionOrDigest).toBe("requests-2.32.3.tar.gz");
    expect(result.analysisSummary.whyBlocked).toHaveLength(1);
  });

  it("presents a pending analysis summary when no decision exists", () => {
    const result = presentArtifact(
      {
        id: "artifact-2",
        catalogKey: "docker:nginx:latest",
        identifier: { type: "docker", name: "nginx", tag: "latest" },
        metadata: {}
      },
      null
    );

    expect(result.analysisSummary.source).toBe("analysis-pending");
    expect(result.metadataSummary.immutableDigest).toBeNull();
  });

  it("presents docker OCI summaries from persisted metadata", () => {
    const result = presentArtifact(
      {
        id: "artifact-docker-1",
        catalogKey: "docker:library/nginx:sha256:docker",
        identifier: {
          type: "docker",
          name: "library/nginx",
          tag: "stable",
          digest: "sha256:docker"
        },
        metadata: {
          docker: {
            requestedTag: "stable",
            mediaType: "application/vnd.oci.image.index.v1+json",
            manifestKind: "index",
            manifestCount: 3,
            platformCount: 3,
            lastResolvedAt: "2026-03-31T10:00:00.000Z",
            lastSuccessfulScanAt: "2026-03-31T09:00:00.000Z"
          },
          latestAnalysisSummary: {
            status: "completed",
            scanner: "trivy",
            source: "trivy",
            resolvedDigest: "sha256:docker",
            mediaType: "application/vnd.oci.image.index.v1+json",
            manifestKind: "index",
            manifestCount: 3,
            platformCount: 3,
            vulnerabilities: { critical: 0, high: 1, medium: 0, low: 0 },
            quarantined: false,
            scanHistory: {
              totalScans: 2,
              successfulScans: 1,
              lastScanAt: "2026-03-31T10:00:00.000Z",
              lastSuccessfulScanAt: "2026-03-31T09:00:00.000Z"
            }
          }
        }
      },
      {
        artifactId: "artifact-docker-1",
        status: "review",
        effectiveStatus: "review",
        mode: "warn",
        score: 58,
        breakdown: {
          vulnerabilities: 18,
          supplyChain: 15,
          provenance: 10,
          freshness: 5,
          maintenance: 5,
          reputation: 3,
          hygiene: 2
        },
        reasons: [{ code: "oci-image-index", message: "Multi-platform index", blocking: false }],
        source: "analysis"
      }
    );

    expect(result.metadataSummary.version).toBe("stable");
    expect(result.metadataSummary.mediaType).toContain("index");
    expect(result.metadataSummary.manifestCount).toBe(3);
    expect(result.displayName).toContain("library/nginx:stable");
    expect(result.analysisSummary.manifestKind).toBe("index");
    expect(result.analysisSummary.scanHistory?.successfulScans).toBe(1);
  });

  it("falls back to latest when no version or tag is available", () => {
    const result = presentArtifact(
      {
        id: "artifact-generic-1",
        catalogKey: "docker:library/nginx",
        identifier: { type: "docker", name: "library/nginx" },
        metadata: {}
      },
      null
    );

    expect(result.metadataSummary.version).toBe("latest");
  });
});
