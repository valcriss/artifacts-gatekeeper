import { describe, expect, it, vi } from "vitest";
import { DownloadApprovedNpmTarballUseCase } from "./download-approved-npm-tarball-use-case.js";

describe("DownloadApprovedNpmTarballUseCase", () => {
  it("downloads tarballs for approved exact-version npm requests", async () => {
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: "artifact-1",
        requestedRange: "1.0.0",
        resolution: {
          packageName: "demo-pkg",
          resolvedVersion: "1.0.0",
          strategy: "pinned"
        },
        decision: {
          status: "approved" as const,
          effectiveStatus: "approved" as const,
          mode: "enforce" as const,
          score: 20,
          source: "analysis",
          breakdown: {
            vulnerabilities: 5,
            supplyChain: 5,
            provenance: 5,
            freshness: 5,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: []
        }
      }))
    };
    const npmRegistry = {
      downloadPackageVersion: vi.fn(async () => ({
        content: new TextEncoder().encode("tarball"),
        sourceUrl: "https://nexus.local/demo-pkg/-/demo-pkg-1.0.0.tgz"
      }))
    };

    const result = await new DownloadApprovedNpmTarballUseCase(
      resolveNpm as never,
      npmRegistry as never
    ).execute({
      packageName: "demo-pkg",
      version: "1.0.0",
      mode: "enforce"
    });

    expect(result.kind).toBe("allowed");
    expect(npmRegistry.downloadPackageVersion).toHaveBeenCalledWith("demo-pkg", "1.0.0");
  });

  it("returns blocked results without downloading tarballs", async () => {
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
            vulnerabilities: 60,
            supplyChain: 20,
            provenance: 5,
            freshness: 5,
            maintenance: 5,
            reputation: 0,
            hygiene: 0
          },
          reasons: [{ code: "critical", message: "Critical CVE", blocking: true }]
        }
      }))
    };
    const npmRegistry = {
      downloadPackageVersion: vi.fn()
    };

    const result = await new DownloadApprovedNpmTarballUseCase(
      resolveNpm as never,
      npmRegistry as never
    ).execute({
      packageName: "demo-pkg",
      version: "1.1.0",
      mode: "enforce"
    });

    expect(result).toMatchObject({
      kind: "blocked",
      packageName: "demo-pkg",
      version: "1.1.0"
    });
    expect(npmRegistry.downloadPackageVersion).not.toHaveBeenCalled();
  });

  it("returns missing when no exact npm resolution is available", async () => {
    const resolveNpm = {
      execute: vi.fn(async () => ({
        ecosystem: "npm" as const,
        artifactId: null,
        requestedRange: "1.2.0",
        resolution: null,
        decision: null
      }))
    };
    const npmRegistry = {
      downloadPackageVersion: vi.fn()
    };

    const result = await new DownloadApprovedNpmTarballUseCase(
      resolveNpm as never,
      npmRegistry as never
    ).execute({
      packageName: "demo-pkg",
      version: "1.2.0",
      mode: "enforce"
    });

    expect(result).toEqual({
      kind: "missing",
      packageName: "demo-pkg",
      version: "1.2.0"
    });
    expect(npmRegistry.downloadPackageVersion).not.toHaveBeenCalled();
  });
});
