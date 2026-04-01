import { describe, expect, it, vi } from "vitest";
import { GetNpmPackageManifestUseCase } from "./get-npm-package-manifest-use-case.js";

describe("GetNpmPackageManifestUseCase", () => {
  it("returns the resolved manifest for compatible allowed versions", async () => {
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: "artifact-1",
        requestedRange: "^1.0.0",
        resolution: {
          packageName: "demo-pkg",
          resolvedVersion: "1.0.5",
          strategy: "compatible"
        },
        decision: {
          status: "approved" as const,
          effectiveStatus: "approved" as const,
          mode: "enforce" as const,
          score: 15,
          source: "fallback",
          breakdown: {
            vulnerabilities: 5,
            supplyChain: 5,
            provenance: 5,
            freshness: 0,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: []
        }
      }))
    };

    const result = await new GetNpmPackageManifestUseCase(resolveNpm as never).execute({
      packageName: "demo-pkg",
      requestedRange: "^1.0.0",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "enforce"
    });

    expect(result).toEqual({
      kind: "allowed",
      manifest: {
        name: "demo-pkg",
        version: "1.0.5",
        dist: {
          tarball: "http://127.0.0.1:3333/npm/demo-pkg/-/demo-pkg-1.0.5.tgz"
        }
      }
    });
  });

  it("returns blocked for explicit blocked versions", async () => {
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: "artifact-2",
        requestedRange: "1.1.0",
        resolution: {
          packageName: "demo-pkg",
          resolvedVersion: "1.1.0",
          strategy: "pinned"
        },
        decision: {
          status: "blocked" as const,
          effectiveStatus: "blocked" as const,
          mode: "enforce" as const,
          score: 95,
          source: "analysis",
          breakdown: {
            vulnerabilities: 95,
            supplyChain: 0,
            provenance: 0,
            freshness: 0,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: [{ code: "critical", message: "blocked", blocking: true }]
        }
      }))
    };

    const result = await new GetNpmPackageManifestUseCase(resolveNpm as never).execute({
      packageName: "demo-pkg",
      requestedRange: "1.1.0",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "enforce"
    });

    expect(result).toMatchObject({
      kind: "blocked",
      packageName: "demo-pkg",
      requestedRange: "1.1.0"
    });
  });

  it("returns missing when the requested range cannot be resolved", async () => {
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: null,
        requestedRange: "^9.0.0",
        resolution: null,
        decision: null
      }))
    };

    const result = await new GetNpmPackageManifestUseCase(resolveNpm as never).execute({
      packageName: "demo-pkg",
      requestedRange: "^9.0.0",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "enforce"
    });

    expect(result).toEqual({ kind: "missing" });
  });

  it("returns an allowed fallback manifest when a blocked range resolves to a different compatible version", async () => {
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: "artifact-3",
        requestedRange: "^1.0.0",
        resolution: {
          packageName: "demo-pkg",
          resolvedVersion: "1.0.5",
          strategy: "compatible"
        },
        decision: {
          status: "blocked" as const,
          effectiveStatus: "warn" as const,
          mode: "warn" as const,
          score: 70,
          source: "fallback",
          breakdown: {
            vulnerabilities: 40,
            supplyChain: 10,
            provenance: 10,
            freshness: 5,
            maintenance: 5,
            reputation: 0,
            hygiene: 0
          },
          reasons: [{ code: "fallback", message: "fallback allowed", blocking: false }]
        }
      }))
    };

    const result = await new GetNpmPackageManifestUseCase(resolveNpm as never).execute({
      packageName: "demo-pkg",
      requestedRange: "^1.0.0",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "warn"
    });

    expect(result).toEqual({
      kind: "allowed",
      manifest: {
        name: "demo-pkg",
        version: "1.0.5",
        dist: {
          tarball: "http://127.0.0.1:3333/npm/demo-pkg/-/demo-pkg-1.0.5.tgz"
        }
      }
    });
  });
});
