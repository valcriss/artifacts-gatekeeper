import { describe, expect, it, vi } from "vitest";
import {
  GetNpmPackumentUseCase,
  toTarballName
} from "./get-npm-packument-use-case.js";

describe("GetNpmPackumentUseCase", () => {
  it("builds npm-compatible metadata with Gatekeeper tarball URLs", async () => {
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "demo-pkg",
        versions: ["1.0.0", "1.0.5", "1.1.0"],
        latest: "1.1.0",
        distTags: { latest: "1.1.0" }
      }))
    };
    const resolveNpm = {
      execute: vi.fn(async ({ requestedRange }: { requestedRange?: string }) => ({
        ecosystem: "npm" as const,
        artifactId: requestedRange === "1.1.0" ? "blocked" : requestedRange,
        requestedRange: requestedRange ?? null,
        resolution: requestedRange === "1.1.0"
          ? { packageName: "demo-pkg", resolvedVersion: "1.1.0", strategy: "pinned" }
          : { packageName: "demo-pkg", resolvedVersion: requestedRange!, strategy: "pinned" },
        decision: requestedRange === "1.1.0"
          ? {
              status: "blocked" as const,
              effectiveStatus: "blocked" as const,
              mode: "enforce" as const,
              score: 99,
              source: "analysis",
              breakdown: {
                vulnerabilities: 99,
                supplyChain: 0,
                provenance: 0,
                freshness: 0,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: [{ code: "blocked", message: "blocked", blocking: true }]
            }
          : {
              status: "approved" as const,
              effectiveStatus: "approved" as const,
              mode: "enforce" as const,
              score: 10,
              source: "analysis",
              breakdown: {
                vulnerabilities: 10,
                supplyChain: 0,
                provenance: 0,
                freshness: 0,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: []
            }
      }))
    };

    const result = await new GetNpmPackumentUseCase(
      npmRegistry as never,
      resolveNpm as never
    ).execute({
      packageName: "demo-pkg",
      registryBaseUrl: "http://127.0.0.1:3333/",
      mode: "enforce"
    });

    expect(result).toEqual({
      name: "demo-pkg",
      "dist-tags": { latest: "1.0.5" },
      versions: {
        "1.0.0": {
          name: "demo-pkg",
          version: "1.0.0",
          dist: {
            tarball: "http://127.0.0.1:3333/npm/demo-pkg/-/demo-pkg-1.0.0.tgz"
          }
        },
        "1.0.5": {
          name: "demo-pkg",
          version: "1.0.5",
          dist: {
            tarball: "http://127.0.0.1:3333/npm/demo-pkg/-/demo-pkg-1.0.5.tgz"
          }
        }
      }
    });
  });

  it("builds stable tarball file names for scoped and unscoped packages", () => {
    expect(toTarballName("demo-pkg", "1.0.0")).toBe("demo-pkg-1.0.0.tgz");
    expect(toTarballName("@demo/pkg", "1.0.0")).toBe("pkg-1.0.0.tgz");
  });

  it("returns an empty packument when no versions remain installable", async () => {
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "demo-pkg",
        versions: ["1.1.0"],
        latest: "1.1.0",
        distTags: { latest: "1.1.0", beta: "1.1.0" }
      }))
    };
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: "blocked",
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
          score: 99,
          source: "analysis",
          breakdown: {
            vulnerabilities: 99,
            supplyChain: 0,
            provenance: 0,
            freshness: 0,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: [{ code: "blocked", message: "blocked", blocking: true }]
        }
      }))
    };

    const result = await new GetNpmPackumentUseCase(
      npmRegistry as never,
      resolveNpm as never
    ).execute({
      packageName: "demo-pkg",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "enforce"
    });

    expect(result).toEqual({
      name: "demo-pkg",
      "dist-tags": {},
      versions: {}
    });
  });

  it("builds scoped tarball URLs with encoded package names", async () => {
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "@demo/pkg",
        versions: ["1.0.0"],
        latest: "1.0.0"
      }))
    };
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: "artifact-1",
        requestedRange: "1.0.0",
        resolution: {
          packageName: "@demo/pkg",
          resolvedVersion: "1.0.0",
          strategy: "pinned"
        },
        decision: {
          status: "approved" as const,
          effectiveStatus: "approved" as const,
          mode: "enforce" as const,
          score: 10,
          source: "analysis",
          breakdown: {
            vulnerabilities: 10,
            supplyChain: 0,
            provenance: 0,
            freshness: 0,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: []
        }
      }))
    };

    const result = await new GetNpmPackumentUseCase(
      npmRegistry as never,
      resolveNpm as never
    ).execute({
      packageName: "@demo/pkg",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "enforce"
    });

    expect(result.versions["1.0.0"]?.dist.tarball).toBe(
      "http://127.0.0.1:3333/npm/%40demo%2Fpkg/-/pkg-1.0.0.tgz"
    );
  });

  it("preserves safe dist-tags while removing blocked ones and recalculating latest", async () => {
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "demo-pkg",
        versions: ["1.0.0", "1.0.5", "1.1.0"],
        latest: "1.1.0",
        distTags: {
          latest: "1.1.0",
          beta: "1.0.5",
          legacy: "1.0.0",
          next: "1.1.0"
        }
      }))
    };
    const resolveNpm = {
      execute: vi.fn(async ({ requestedRange }: { requestedRange?: string }) => ({
        ecosystem: "npm" as const,
        artifactId: requestedRange,
        requestedRange: requestedRange ?? null,
        resolution: {
          packageName: "demo-pkg",
          resolvedVersion: requestedRange!,
          strategy: "pinned"
        },
        decision: requestedRange === "1.1.0"
          ? {
              status: "blocked" as const,
              effectiveStatus: "blocked" as const,
              mode: "enforce" as const,
              score: 99,
              source: "analysis",
              breakdown: {
                vulnerabilities: 99,
                supplyChain: 0,
                provenance: 0,
                freshness: 0,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: [{ code: "blocked", message: "blocked", blocking: true }]
            }
          : {
              status: "approved" as const,
              effectiveStatus: "approved" as const,
              mode: "enforce" as const,
              score: 10,
              source: "analysis",
              breakdown: {
                vulnerabilities: 10,
                supplyChain: 0,
                provenance: 0,
                freshness: 0,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: []
            }
      }))
    };

    const result = await new GetNpmPackumentUseCase(
      npmRegistry as never,
      resolveNpm as never
    ).execute({
      packageName: "demo-pkg",
      registryBaseUrl: "http://127.0.0.1:3333",
      mode: "enforce"
    });

    expect(result["dist-tags"]).toEqual({
      beta: "1.0.5",
      legacy: "1.0.0",
      latest: "1.0.5"
    });
  });
});
