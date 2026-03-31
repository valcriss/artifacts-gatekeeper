import { describe, expect, it, vi } from "vitest";
import { ResolveDockerArtifactUseCase } from "./resolve-docker-artifact-use-case.js";

describe("ResolveDockerArtifactUseCase", () => {
  const buildUseCase = (resolveTag = vi.fn(async () => ({
    repository: "library/nginx",
    tag: "latest",
    digest: "sha256:abcd",
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    manifestKind: "manifest" as const,
    manifestCount: 1,
    platformCount: 1
  }))) => {
    const artifacts = {
      findByCatalogKey: vi.fn(async () => null),
      save: vi.fn(async (value) => ({
        id: "artifact-docker-1",
        catalogKey: value.catalogKey,
        identifier: value.identifier,
        metadata: value.metadata
      }))
    };
    const decisions = {
      findLatestByArtifactId: vi.fn(async () => null),
      save: vi.fn(async (value) => value)
    };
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
    const analyses = { create: vi.fn(async (value) => value) };
    const scheduler = { enqueue: vi.fn(async () => undefined) };
    const caches = {
      metadata: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
      decision: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
      resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) }
    };
    const useCase = new ResolveDockerArtifactUseCase(
      artifacts as never,
      decisions as never,
      scoringConfigs as never,
      analyses as never,
      { resolveTag } as never,
      caches as never,
      scheduler as never
    );
    return { useCase, decisions, analyses, caches, scheduler };
  };

  it("resolves tags to immutable digests", async () => {
    const { useCase, caches, scheduler } = buildUseCase();

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "observation"
    });

    expect(result.resolution?.digest).toBe("sha256:abcd");
    expect(result.resolution?.strategy).toBe("digest");
    expect(result.decision.status).toBe("approved");
    expect(caches.decision.set).toHaveBeenCalled();
    expect(result.decision.source).toBe("fallback");
    expect(scheduler.enqueue).toHaveBeenCalled();
  });

  it("returns a blocked decision when the registry cannot provide a digest", async () => {
    const { useCase, decisions, analyses } = buildUseCase(vi.fn(async () => {
      throw new Error("Missing digest");
    }));

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "enforce"
    });

    expect(result.resolution).toBeNull();
    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("digest-unavailable");
    expect(decisions.save).toHaveBeenCalled();
    expect(analyses.create).toHaveBeenCalled();
  });

  it("returns a cached decision when the digest decision cache is warm", async () => {
    const { useCase, caches, scheduler } = buildUseCase();
    caches.decision.get = vi.fn(async () => ({
      artifactId: "artifact-docker-1",
      status: "approved",
      effectiveStatus: "approved",
      mode: "observation",
      score: 0,
      breakdown: {
        vulnerabilities: 0,
        supplyChain: 0,
        provenance: 0,
        freshness: 0,
        maintenance: 0,
        reputation: 0,
        hygiene: 0
      },
      reasons: [],
      source: "analysis"
    }));

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "observation"
    });

    expect(result.decision.source).toBe("cache");
    expect(scheduler.enqueue).not.toHaveBeenCalled();
  });

  it("returns a persisted decision when cache is cold", async () => {
    const { useCase, decisions, scheduler } = buildUseCase();
    decisions.findLatestByArtifactId = vi.fn(async () => ({
      artifactId: "artifact-docker-1",
      status: "review",
      effectiveStatus: "review",
      mode: "warn",
      score: 60,
      breakdown: {
        vulnerabilities: 0,
        supplyChain: 20,
        provenance: 20,
        freshness: 5,
        maintenance: 5,
        reputation: 5,
        hygiene: 5
      },
      reasons: [{ code: "stored", message: "Stored decision", blocking: false }],
      source: "analysis"
    }));

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "warn"
    });

    expect(result.decision.status).toBe("review");
    expect(scheduler.enqueue).not.toHaveBeenCalled();
  });

  it("blocks forbidden docker media types synchronously", async () => {
    const resolveTag = vi.fn(async () => ({
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:abcd",
      mediaType: "application/vnd.oci.artifact.manifest.v1+json",
      manifestKind: "unknown" as const,
      manifestCount: 0,
      platformCount: 0
    }));
    const { useCase, scheduler } = buildUseCase(resolveTag);

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "enforce"
    });

    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("unsupported-media-type");
    expect(scheduler.enqueue).not.toHaveBeenCalled();
  });

  it("blocks empty OCI indexes synchronously", async () => {
    const resolveTag = vi.fn(async () => ({
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:empty",
      mediaType: "application/vnd.oci.image.index.v1+json",
      manifestKind: "index" as const,
      manifestCount: 0,
      platformCount: 0
    }));
    const { useCase, scheduler } = buildUseCase(resolveTag);

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "enforce"
    });

    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("empty-manifest-index");
    expect(scheduler.enqueue).not.toHaveBeenCalled();
  });

  it("uses cached docker metadata before calling Harbor", async () => {
    const resolveTag = vi.fn(async () => ({
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:from-registry",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      manifestKind: "manifest" as const,
      manifestCount: 1,
      platformCount: 1
    }));
    const { useCase, caches } = buildUseCase(resolveTag);
    caches.metadata.get = vi.fn(async () => ({
      repository: "library/nginx",
      tag: "stable",
      digest: "sha256:from-cache",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      manifestKind: "manifest",
      manifestCount: 1,
      platformCount: 1
    }));

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "stable",
      mode: "warn"
    });

    expect(result.resolution?.digest).toBe("sha256:from-cache");
    expect(resolveTag).not.toHaveBeenCalled();
  });

  it("adds an OCI index hint while a docker scan is pending", async () => {
    const resolveTag = vi.fn(async () => ({
      repository: "library/nginx",
      tag: "multi",
      digest: "sha256:index",
      mediaType: "application/vnd.oci.image.index.v1+json",
      manifestKind: "index" as const,
      manifestCount: 2,
      platformCount: 2
    }));
    const { useCase } = buildUseCase(resolveTag);

    const result = await useCase.execute({
      repository: "library/nginx",
      tag: "multi",
      mode: "observation"
    });

    expect(result.decision.reasons.some((reason) => reason.code === "oci-image-index")).toBe(true);
    expect(result.decision.source).toBe("fallback");
  });

  it("keeps existing docker analysis metadata and resolves without a scheduler", async () => {
    const { useCase, caches } = buildUseCase();
    const artifacts = {
      findByCatalogKey: vi.fn(async () => ({
        id: "artifact-docker-1",
        catalogKey: "docker:library/nginx:sha256:abcd",
        identifier: { type: "docker" as const, name: "library/nginx", tag: "latest", digest: "sha256:abcd" },
        metadata: {
          latestAnalysisSummary: {
            status: "completed",
            scanner: "docker-policy",
            source: "docker-policy",
            resolvedDigest: "sha256:abcd",
            vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
            quarantined: false
          }
        }
      })),
      save: vi.fn(async (value) => ({
        id: value.id ?? "artifact-docker-1",
        catalogKey: value.catalogKey,
        identifier: value.identifier,
        metadata: value.metadata
      }))
    };
    const decisions = {
      findLatestByArtifactId: vi.fn(async () => null),
      save: vi.fn(async (value) => value)
    };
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
    const analyses = { create: vi.fn(async (value) => value) };
    const schedulerless = new ResolveDockerArtifactUseCase(
      artifacts as never,
      decisions as never,
      scoringConfigs as never,
      analyses as never,
      { resolveTag: vi.fn(async () => ({
        repository: "library/nginx",
        tag: "latest",
        digest: "sha256:abcd",
        mediaType: "application/vnd.oci.image.manifest.v1+json",
        manifestKind: "manifest" as const,
        manifestCount: 1,
        platformCount: 1
      })) } as never,
      caches as never
    );

    const result = await schedulerless.execute({
      repository: "library/nginx",
      tag: "latest",
      mode: "observation"
    });

    expect(result.decision.source).toBe("fallback");
    expect(result.resolution?.digest).toBe("sha256:abcd");
  });
});
