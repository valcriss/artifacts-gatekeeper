import { describe, expect, it, vi } from "vitest";
import { AnalyzeDockerArtifactUseCase } from "./analyze-docker-artifact-use-case.js";

describe("AnalyzeDockerArtifactUseCase", () => {
  const buildUseCase = (summary = {
    status: "completed" as const,
    scanner: "docker-policy" as const,
    source: "docker-policy" as const,
    resolvedDigest: "sha256:docker",
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    manifestKind: "manifest" as const,
    manifestCount: 1,
    platformCount: 1,
    vulnerabilities: { critical: 0, high: 1, medium: 0, low: 0 },
    quarantined: false
  }) => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-docker-1",
        catalogKey: "docker:library/nginx:sha256:docker",
        identifier: { type: "docker" as const, name: "library/nginx", tag: "latest", digest: "sha256:docker" },
        metadata: { ecosystem: "docker" }
      })),
      save: vi.fn(async (value) => ({
        id: value.id ?? "artifact-docker-1",
        catalogKey: value.catalogKey,
        identifier: value.identifier,
        metadata: value.metadata
      }))
    };
    const decisions = { save: vi.fn(async (value) => value) };
    const scoringConfigs = {
      getActive: vi.fn(async () => ({
        version: 1,
        policy: {
          weights: {
            vulnerabilities: 25,
            supplyChain: 20,
            provenance: 15,
            freshness: 10,
            maintenance: 10,
            reputation: 10,
            hygiene: 10
          },
          thresholds: { warn: 40, review: 60, block: 80 }
        }
      }))
    };
    const analyses = {
      create: vi.fn(async (value) => value),
      listByArtifactId: vi.fn(async () => [])
    };
    const analyzer = { analyze: vi.fn(async () => summary) };
    const caches = {
      metadata: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
      decision: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
      resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) }
    };
    const useCase = new AnalyzeDockerArtifactUseCase(
      artifacts as never,
      decisions as never,
      scoringConfigs as never,
      analyses as never,
      analyzer as never,
      caches as never
    );
    return { useCase, decisions, analyses, caches, analyzer, artifacts };
  };

  it("persists completed docker scans and decision cache by digest", async () => {
    const { useCase, decisions, analyses, caches } = buildUseCase();

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:docker",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      mode: "warn"
    });

    expect(result.summary.status).toBe("completed");
    expect(result.decision.source).toBe("analysis");
    expect(decisions.save).toHaveBeenCalled();
    expect(analyses.create).toHaveBeenCalled();
    expect(caches.decision.set).toHaveBeenCalled();
  });

  it("blocks forbidden media types after docker analysis", async () => {
    const { useCase } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:docker",
      mediaType: "application/vnd.oci.artifact.manifest.v1+json",
      manifestKind: "unknown" as const,
      manifestCount: 0,
      platformCount: 0,
      vulnerabilities: { critical: 0, high: 1, medium: 0, low: 0 },
      quarantined: false
    });

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:docker",
      mediaType: "application/vnd.oci.artifact.manifest.v1+json",
      mode: "enforce"
    });

    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("unsupported-media-type");
  });

  it("creates a docker artifact and keeps scan-unavailable as a non-blocking signal", async () => {
    const { useCase, artifacts, analyses } = buildUseCase({
      status: "unavailable" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:docker",
      mediaType: "application/vnd.docker.distribution.manifest.v2+json",
      manifestKind: "manifest" as const,
      manifestCount: 1,
      platformCount: 1,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false,
      unavailableReason: "trivy timeout"
    });

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:docker",
      mode: "warn"
    });

    expect(result.decision.status).toBe("approved");
    expect(result.decision.reasons.some((reason) => reason.code === "scan-unavailable")).toBe(true);
    expect(artifacts.save).toHaveBeenCalled();
    expect(analyses.create).toHaveBeenCalledWith(expect.objectContaining({ status: "fallback" }));
  });

  it("blocks critical vulnerabilities reported by docker analysis", async () => {
    const { useCase } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:docker",
      manifestKind: "manifest" as const,
      manifestCount: 1,
      platformCount: 1,
      vulnerabilities: { critical: 2, high: 0, medium: 0, low: 0 },
      quarantined: false
    });

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:docker",
      mode: "enforce"
    });

    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("critical-vulnerability");
  });

  it("blocks OCI indexes without usable platform manifests", async () => {
    const { useCase } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:index",
      mediaType: "application/vnd.oci.image.index.v1+json",
      manifestKind: "index" as const,
      manifestCount: 0,
      platformCount: 0,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false
    });

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:index",
      mode: "enforce"
    });

    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("empty-manifest-index");
  });

  it("captures digest scan history in the persisted summary", async () => {
    const { useCase, analyses, artifacts } = buildUseCase();
    analyses.listByArtifactId = vi.fn(async () => [
      {
        artifactId: "artifact-docker-1",
        scanner: "docker-policy",
        status: "completed",
        summary: {},
        createdAt: "2026-03-01T00:00:00.000Z"
      }
    ]);

    await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:docker",
      mode: "warn"
    });

    expect(artifacts.save).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        latestAnalysisSummary: expect.objectContaining({
          scanHistory: expect.objectContaining({ successfulScans: 1, totalScans: 1 })
        })
      })
    }));
  });

  it("blocks quarantined docker digests", async () => {
    const { useCase } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:quarantine",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      manifestKind: "manifest" as const,
      manifestCount: 1,
      platformCount: 1,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: true
    });

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:quarantine",
      mode: "enforce"
    });

    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("quarantined-digest");
  });

  it("records docker-scan-complete when digest history is already available", async () => {
    const { useCase, analyses } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:stable",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      manifestKind: "manifest" as const,
      manifestCount: 1,
      platformCount: 1,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false
    });
    analyses.listByArtifactId = vi.fn(async () => [
      {
        artifactId: "artifact-docker-1",
        scanner: "docker-policy",
        status: "completed",
        summary: {},
        createdAt: "2026-03-20T00:00:00.000Z"
      }
    ]);

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:stable",
      mode: "warn"
    });

    expect(result.decision.reasons.some((reason) => reason.code === "docker-scan-complete")).toBe(true);
    expect(result.decision.reasons.some((reason) => reason.code === "digest-scan-history-missing")).toBe(false);
  });

  it("hydrates OCI manifest defaults when the scanner omits them", async () => {
    const { useCase, artifacts } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:manifest",
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false
    });

    await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:manifest",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      mode: "warn"
    });

    expect(artifacts.save).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        docker: expect.objectContaining({ manifestKind: "manifest", manifestCount: 1, platformCount: 1 })
      })
    }));
  });

  it("keeps scan-unavailable less severe when a successful digest scan already exists", async () => {
    const { useCase, analyses } = buildUseCase({
      status: "unavailable" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:docker",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      manifestKind: "manifest" as const,
      manifestCount: 1,
      platformCount: 1,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false,
      unavailableReason: "temporary registry timeout"
    });
    analyses.listByArtifactId = vi.fn(async () => [
      {
        artifactId: "artifact-docker-1",
        scanner: "docker-policy",
        status: "completed",
        summary: {},
        createdAt: "2026-03-25T00:00:00.000Z"
      }
    ]);

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:docker",
      mode: "warn"
    });

    expect(result.decision.reasons.some((reason) => reason.code === "digest-scan-history-missing")).toBe(false);
    expect(result.summary.scanHistory?.successfulScans).toBe(1);
  });

  it("penalizes unknown OCI manifests without blocking them outright", async () => {
    const { useCase, artifacts } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:unknown",
      mediaType: "application/vnd.oci.unknown.v1+json",
      manifestKind: "unknown" as const,
      manifestCount: 0,
      platformCount: 0,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false
    });

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:unknown",
      mode: "warn"
    });

    expect(result.decision.status).toBe("blocked");
    expect(artifacts.save).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        docker: expect.objectContaining({ manifestKind: "unknown" })
      })
    }));
  });

  it("adds extra OCI index penalties for wide multi-platform indexes", async () => {
    const { useCase, analyses } = buildUseCase({
      status: "completed" as const,
      scanner: "docker-policy" as const,
      source: "docker-policy" as const,
      resolvedDigest: "sha256:wide",
      mediaType: "application/vnd.oci.image.index.v1+json",
      manifestKind: "index" as const,
      manifestCount: 5,
      platformCount: 5,
      vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
      quarantined: false
    });
    analyses.listByArtifactId = vi.fn(async () => [
      { artifactId: "artifact-docker-1", scanner: "docker-policy", status: "completed", summary: {}, createdAt: "2025-01-01T00:00:00.000Z" },
      { artifactId: "artifact-docker-1", scanner: "docker-policy", status: "completed", summary: {}, createdAt: "2024-12-01T00:00:00.000Z" },
      { artifactId: "artifact-docker-1", scanner: "docker-policy", status: "completed", summary: {}, createdAt: "2024-11-01T00:00:00.000Z" },
      { artifactId: "artifact-docker-1", scanner: "docker-policy", status: "completed", summary: {}, createdAt: "2024-10-01T00:00:00.000Z" }
    ]);

    const result = await useCase.execute({
      artifactId: "artifact-docker-1",
      repository: "library/nginx",
      tag: "multi",
      digest: "sha256:wide",
      mode: "warn"
    });

    expect(result.decision.reasons.some((reason) => reason.code === "oci-image-index")).toBe(true);
    expect(result.decision.breakdown.provenance).toBeGreaterThan(20);
    expect(result.summary.scanHistory?.successfulScans).toBe(4);
  });
});
