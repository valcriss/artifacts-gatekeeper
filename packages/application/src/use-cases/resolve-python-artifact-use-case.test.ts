import { describe, expect, it, vi } from "vitest";
import { ResolvePythonArtifactUseCase } from "./resolve-python-artifact-use-case.js";

const buildUseCase = (files: Array<{
  version: string;
  name: string;
  kind: "wheel" | "sdist";
  platform?: string;
  requiresPython?: string;
  yanked?: boolean;
}>) => {
  const artifacts = {
    save: vi.fn(async (value) => ({
      id: "artifact-python-1",
      catalogKey: value.catalogKey,
      identifier: value.identifier,
      metadata: value.metadata
    }))
  };
  const artifactFiles = {
    replaceForArtifact: vi.fn(async (_artifactId, stored) => stored),
    listByArtifactId: vi.fn(async () => [])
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
  const analyses = { create: vi.fn(async (value) => value) };
  const pythonRegistry = {
    getPackageMetadata: vi.fn(async () => ({
      name: "requests",
      versions: ["2.32.3"],
      files
    }))
  };
  const caches = {
    metadata: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
    decision: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
    resolution: { get: vi.fn(async () => null), set: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) }
  };
  const useCase = new ResolvePythonArtifactUseCase(
    artifacts as never,
    artifactFiles as never,
    decisions as never,
    scoringConfigs as never,
    analyses as never,
    pythonRegistry as never,
    caches as never
  );
  return { useCase, artifacts, artifactFiles, decisions, analyses, caches };
};

describe("ResolvePythonArtifactUseCase", () => {
  it("returns cached python decisions when decision and resolution caches are warm", async () => {
    const { useCase, decisions, analyses, caches } = buildUseCase([
      {
        version: "2.32.3",
        name: "requests-2.32.3-py3-none-any.whl",
        kind: "wheel",
        platform: "any",
        requiresPython: ">=3.8"
      }
    ]);
    caches.decision.get.mockResolvedValueOnce({
      artifactId: "artifact-python-1",
      status: "approved",
      effectiveStatus: "approved",
      mode: "observation",
      score: 10,
      breakdown: {
        vulnerabilities: 0,
        supplyChain: 10,
        provenance: 10,
        freshness: 10,
        maintenance: 5,
        reputation: 5,
        hygiene: 5
      },
      reasons: [],
      source: "cache"
    });
    caches.resolution.get.mockResolvedValueOnce({
      packageName: "requests",
      resolvedVersion: "2.32.3",
      strategy: "pinned",
      file: { name: "requests-2.32.3-py3-none-any.whl", kind: "wheel" }
    });

    const result = await useCase.execute({
      packageName: "requests",
      version: "2.32.3",
      mode: "observation"
    });

    expect(result.decision.source).toBe("cache");
    expect(decisions.save).not.toHaveBeenCalled();
    expect(analyses.create).not.toHaveBeenCalled();
  });

  it("persists files and approves a compatible wheel", async () => {
    const { useCase, artifactFiles, caches } = buildUseCase([
      { version: "2.32.3", name: "requests-2.32.3.tar.gz", kind: "sdist" },
      {
        version: "2.32.3",
        name: "requests-2.32.3-py3-none-any.whl",
        kind: "wheel",
        platform: "any",
        requiresPython: ">=3.8"
      }
    ]);

    const result = await useCase.execute({
      packageName: "requests",
      version: "2.32.3",
      pythonVersion: "3.11",
      platform: "linux-x86_64",
      mode: "observation"
    });

    expect(result.resolution?.file?.kind).toBe("wheel");
    expect(result.decision.status).toBe("approved");
    expect(artifactFiles.replaceForArtifact).toHaveBeenCalled();
    expect(caches.decision.set).toHaveBeenCalled();
    expect(caches.resolution.set).toHaveBeenCalled();
  });

  it("warns when a source distribution is selected", async () => {
    const { useCase } = buildUseCase([
      { version: "1.0.0", name: "legacy-1.0.0.tar.gz", kind: "sdist" }
    ]);

    const result = await useCase.execute({
      packageName: "legacy",
      version: "1.0.0",
      pythonVersion: "3.11",
      platform: "linux-x86_64",
      mode: "warn"
    });

    expect(result.resolution?.file?.kind).toBe("sdist");
    expect(result.decision.reasons.map((entry) => entry.code)).toContain("source-distribution-selected");
  });

  it("blocks yanked releases", async () => {
    const { useCase } = buildUseCase([
      {
        version: "1.0.0",
        name: "empty-1.0.0-py3-none-any.whl",
        kind: "wheel",
        yanked: true
      }
    ]);

    const result = await useCase.execute({
      packageName: "empty",
      version: "1.0.0",
      mode: "enforce"
    });

    expect(result.resolution).toBeNull();
    expect(result.decision.status).toBe("blocked");
    expect(result.decision.reasons[0]?.code).toBe("yanked-release");
  });

  it("blocks incompatible files when source distributions are forbidden", async () => {
    const { useCase } = buildUseCase([
      { version: "1.0.0", name: "legacy-1.0.0.tar.gz", kind: "sdist", requiresPython: ">=3.8" }
    ]);

    const result = await useCase.execute({
      packageName: "legacy",
      version: "1.0.0",
      pythonVersion: "3.11",
      allowSourceDistributions: false,
      mode: "enforce"
    });

    expect(result.resolution).toBeNull();
    expect(result.decision.reasons.map((entry) => entry.code)).toContain("source-distribution-forbidden");
  });

  it("blocks when no compatible python file is available", async () => {
    const { useCase } = buildUseCase([
      {
        version: "1.0.0",
        name: "future-only-1.0.0-py3-none-any.whl",
        kind: "wheel",
        requiresPython: ">=3.12",
        platform: "any"
      }
    ]);

    const result = await useCase.execute({
      packageName: "future-only",
      version: "1.0.0",
      pythonVersion: "3.11",
      mode: "enforce"
    });

    expect(result.resolution).toBeNull();
    expect(result.decision.reasons.map((entry) => entry.code)).toContain("no-compatible-python-file");
  });
});
