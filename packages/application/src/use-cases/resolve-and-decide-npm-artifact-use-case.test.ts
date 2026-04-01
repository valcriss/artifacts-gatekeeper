import { describe, expect, it, vi } from "vitest";
import { ResolveAndDecideNpmArtifactUseCase } from "./resolve-and-decide-npm-artifact-use-case.js";

const buildUseCase = (options?: {
  decisionCacheValue?: Record<string, unknown> | null;
  versions?: string[];
  analysis?: Record<string, number | unknown[] | Record<string, unknown>>;
  analysisByVersion?: Record<string, Record<string, number | unknown[] | Record<string, unknown>>>;
}) => {
  const artifacts = {
    save: vi.fn(async () => ({
      id: "artifact-1",
      catalogKey: "npm:lodash:4.17.21",
      identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
      metadata: {}
    }))
  };
  const decisions = {
    save: vi.fn(async (value) => value),
    findLatestByArtifactId: vi.fn(),
    listByArtifactId: vi.fn(async () => [])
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
  const analyzer = {
    analyze: vi.fn(async (identifier?: { version?: string }) => ({
      vulnerabilities: 5,
      supplyChain: 5,
      provenance: 5,
      freshness: 5,
      maintenance: 5,
      reputation: 5,
      hygiene: 5,
      analysisSummary: {
        status: "completed",
        scanner: "trivy",
        source: "trivy",
        resolvedVersion: identifier?.version ?? "4.17.21",
        vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
        quarantined: false
      },
      reasons: [],
      ...options?.analysis,
      ...(identifier?.version ? options?.analysisByVersion?.[identifier.version] : undefined)
    }))
  };
  const analyses = { create: vi.fn(async (value) => value), listByArtifactId: vi.fn(async () => []) };
  const npmRegistry = {
    getPackageMetadata: vi.fn(async () => ({
      name: "lodash",
      versions: options?.versions ?? ["4.17.20", "4.17.21"],
      latest: "4.17.21",
      quarantinedVersions: []
    })),
    downloadPackageVersion: vi.fn(async () => ({
      content: new Uint8Array(),
      sourceUrl: "https://nexus.local/lodash/-/lodash-4.17.21.tgz"
    }))
  };
  const caches = {
    metadata: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) },
    decision: {
      get: vi.fn(async () => options?.decisionCacheValue ?? null),
      set: vi.fn(async () => undefined)
    },
    resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) }
  };
  const useCase = new ResolveAndDecideNpmArtifactUseCase(
    artifacts as never,
    decisions as never,
    scoringConfigs as never,
    analyzer as never,
    analyses as never,
    npmRegistry as never,
    caches as never
  );
  return { useCase, artifacts, decisions, analyzer, analyses, npmRegistry, caches };
};

describe("ResolveAndDecideNpmArtifactUseCase", () => {
  it("resolves a compatible caret range and marks fallback provenance", async () => {
    const { useCase } = buildUseCase();
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "^4.17.0",
      mode: "observation"
    });

    expect(result.resolution?.resolvedVersion).toBe("4.17.21");
    expect(result.decision?.source).toBe("fallback");
  });

  it("returns a cached decision without re-analyzing", async () => {
    const cachedDecision = {
      artifactId: "artifact-1",
      status: "approved",
      effectiveStatus: "approved",
      mode: "observation",
      score: 15,
      breakdown: {
        vulnerabilities: 5,
        supplyChain: 5,
        provenance: 5,
        freshness: 0,
        maintenance: 0,
        reputation: 0,
        hygiene: 0
      },
      reasons: [],
      source: "analysis"
    };
    const { useCase, analyzer, decisions } = buildUseCase({ decisionCacheValue: cachedDecision });
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "4.17.21",
      mode: "observation"
    });

    expect(result.decision?.source).toBe("cache");
    expect(analyzer.analyze).not.toHaveBeenCalled();
    expect(decisions.save).not.toHaveBeenCalled();
  });

  it("keeps a pinned blocked version instead of silently substituting", async () => {
    const { useCase } = buildUseCase({
      analysis: {
        vulnerabilities: 95,
        supplyChain: 10,
        provenance: 5,
        freshness: 5,
        maintenance: 5,
        reputation: 5,
        hygiene: 5,
        reasons: [{ code: "critical", message: "Critical CVE", blocking: true }]
      }
    });
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "4.17.20",
      mode: "enforce"
    });

    expect(result.resolution?.resolvedVersion).toBe("4.17.20");
    expect(result.decision?.status).toBe("blocked");
  });

  it("keeps pinned blocked versions installable in warn mode via effective status", async () => {
    const { useCase } = buildUseCase({
      analysis: {
        vulnerabilities: 95,
        supplyChain: 10,
        provenance: 5,
        freshness: 5,
        maintenance: 5,
        reputation: 5,
        hygiene: 5,
        reasons: [{ code: "critical", message: "Critical CVE", blocking: true }]
      }
    });
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "4.17.20",
      mode: "warn"
    });

    expect(result.resolution?.resolvedVersion).toBe("4.17.20");
    expect(result.decision?.status).toBe("blocked");
    expect(result.decision?.effectiveStatus).toBe("warn");
  });

  it("keeps pinned blocked versions installable in observation mode via effective status", async () => {
    const { useCase } = buildUseCase({
      analysis: {
        vulnerabilities: 95,
        supplyChain: 10,
        provenance: 5,
        freshness: 5,
        maintenance: 5,
        reputation: 5,
        hygiene: 5,
        reasons: [{ code: "critical", message: "Critical CVE", blocking: true }]
      }
    });
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "4.17.20",
      mode: "observation"
    });

    expect(result.resolution?.resolvedVersion).toBe("4.17.20");
    expect(result.decision?.status).toBe("blocked");
    expect(result.decision?.effectiveStatus).toBe("approved");
  });

  it("returns null when no compatible version matches the requested range", async () => {
    const { useCase } = buildUseCase({ versions: ["5.0.0"] });
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "~4.17.0",
      mode: "warn"
    });

    expect(result).toEqual({
      ecosystem: "npm",
      artifactId: null,
      requestedRange: "~4.17.0",
      resolution: null,
      decision: null
    });
  });
});
