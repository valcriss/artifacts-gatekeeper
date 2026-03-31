import { describe, expect, it, vi } from "vitest";
import { AnalyzeArtifactUseCase } from "./analyze-artifact-use-case.js";

describe("AnalyzeArtifactUseCase", () => {
  it("stores the artifact and its decision", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-1",
        catalogKey: "npm:lodash:4.17.21",
        identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
        metadata: {}
      })),
      save: vi.fn(async () => ({
        id: "artifact-1",
        catalogKey: "npm:lodash:4.17.21",
        identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
        metadata: {}
      }))
    };
    const decisions = {
      save: vi.fn(async (value) => value),
      findLatestByArtifactId: vi.fn(async () => null)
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
      analyze: vi.fn(async () => ({
        vulnerabilities: 20,
        supplyChain: 15,
        provenance: 10,
        freshness: 10,
        maintenance: 10,
        reputation: 5,
        hygiene: 5,
        reasons: []
      }))
    };
    const caches = {
      metadata: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) },
      decision: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) },
      resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) }
    };
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "lodash",
        versions: ["4.17.21"],
        latest: "4.17.21",
        quarantinedVersions: []
      })),
      downloadPackageVersion: vi.fn(async () => ({
        content: new Uint8Array(),
        sourceUrl: "https://nexus.local/lodash/-/lodash-4.17.21.tgz"
      }))
    };
    const useCase = new AnalyzeArtifactUseCase(
      artifacts as never,
      decisions as never,
      scoringConfigs,
      analyzer,
      "observation",
      { create: vi.fn(async () => undefined) } as never,
      caches,
      npmRegistry
    );

    const result = await useCase.execute({
      type: "npm",
      name: "lodash",
      version: "4.17.21"
    });

    expect(artifacts.save).toHaveBeenCalledTimes(2);
    expect(decisions.save).toHaveBeenCalledOnce();
    expect(caches.decision.set).toHaveBeenCalledOnce();
    expect(result.decision?.effectiveStatus).toBe("approved");
    expect(result.ecosystem).toBe("npm");
  });

  it("returns cached decisions without re-analyzing", async () => {
    const analyzer = { analyze: vi.fn() };
    const caches = {
      metadata: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) },
      decision: {
        get: vi.fn(async () => ({
          artifactId: "artifact-1",
          status: "warn",
          effectiveStatus: "approved",
          mode: "observation",
          score: 42,
          breakdown: {
            vulnerabilities: 10,
            supplyChain: 10,
            provenance: 10,
            freshness: 4,
            maintenance: 4,
            reputation: 2,
            hygiene: 2
          },
          reasons: [],
          source: "cache"
        })),
        set: vi.fn(async () => undefined)
      },
      resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) }
    };
    const useCase = new AnalyzeArtifactUseCase(
      { save: vi.fn(), findById: vi.fn(), search: vi.fn() } as never,
      { save: vi.fn(), findLatestByArtifactId: vi.fn() } as never,
      { getActive: vi.fn() } as never,
      analyzer as never,
      "observation",
      undefined,
      caches as never
    );

    const result = await useCase.execute({ type: "npm", name: "lodash", version: "4.17.21" });

    expect(result.decision?.source).toBe("cache");
    expect(analyzer.analyze).not.toHaveBeenCalled();
  });

  it("skips metadata prefetch for non-npm artifacts", async () => {
    const analyzer = {
      analyze: vi.fn(async () => ({
        vulnerabilities: 10,
        supplyChain: 10,
        provenance: 10,
        freshness: 10,
        maintenance: 10,
        reputation: 10,
        hygiene: 10,
        reasons: []
      }))
    };
    const useCase = new AnalyzeArtifactUseCase(
      {
        save: vi.fn(async () => ({
          id: "artifact-2",
          catalogKey: "docker:nginx:latest",
          identifier: { type: "docker", name: "nginx", tag: "latest" },
          metadata: {}
        }))
      } as never,
      { save: vi.fn(async (value) => value), findLatestByArtifactId: vi.fn() } as never,
      {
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
      } as never,
      analyzer as never,
      "warn"
    );

    const result = await useCase.execute({ type: "docker", name: "nginx", tag: "latest" });

    expect(result.decision?.mode).toBe("warn");
    expect(result.ecosystem).toBe("docker");
    expect(analyzer.analyze).toHaveBeenCalledOnce();
  });

  it("does not refetch metadata when metadata cache is already warm", async () => {
    const caches = {
      metadata: { get: vi.fn(async () => ({ latest: "4.17.21" })), set: vi.fn(async () => undefined) },
      decision: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) },
      resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) }
    };
    const npmRegistry = {
      getPackageMetadata: vi.fn(),
      downloadPackageVersion: vi.fn()
    };
    const useCase = new AnalyzeArtifactUseCase(
      {
        findById: vi.fn(async () => ({
          id: "artifact-1",
          catalogKey: "npm:lodash:4.17.21",
          identifier: { type: "npm", name: "lodash", version: "4.17.21" },
          metadata: {}
        })),
        save: vi.fn(async () => ({
          id: "artifact-1",
          catalogKey: "npm:lodash:4.17.21",
          identifier: { type: "npm", name: "lodash", version: "4.17.21" },
          metadata: {}
        }))
      } as never,
      { save: vi.fn(async (value) => value), findLatestByArtifactId: vi.fn() } as never,
      {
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
      } as never,
      {
        analyze: vi.fn(async () => ({
          vulnerabilities: 10,
          supplyChain: 10,
          provenance: 10,
          freshness: 10,
          maintenance: 10,
          reputation: 10,
          hygiene: 10,
          reasons: []
        }))
      } as never,
      "observation",
      { create: vi.fn(async () => undefined) } as never,
      caches as never,
      npmRegistry as never
    );

    await useCase.execute({ type: "npm", name: "lodash", version: "4.17.21" });

    expect(npmRegistry.getPackageMetadata).not.toHaveBeenCalled();
    expect(caches.metadata.set).not.toHaveBeenCalled();
  });
});
