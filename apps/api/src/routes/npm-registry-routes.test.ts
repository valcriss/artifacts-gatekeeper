import Fastify from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import type { ApiDependencies } from "../types.js";
import type { RouteUseCases } from "./route-use-cases.js";
import { registerNpmRegistryRoutes } from "./npm-registry-routes.js";

describe("npm registry routes", () => {
  afterEach(async () => {
    await Promise.all(trackedApps.splice(0).map((app) => app.close()));
  });

  it("returns a blocked payload for explicitly blocked scoped manifests", async () => {
    const app = createTestApp({
      getNpmManifest: {
        execute: async () => ({
          kind: "blocked" as const,
          artifactId: "artifact-1",
          packageName: "@demo/pkg",
          requestedRange: "1.1.0",
          decision: {
            effectiveStatus: "blocked",
            score: 99,
            reasons: [{ code: "critical", message: "blocked", blocking: true }]
          }
        })
      }
    });

    const response = await app.inject({
      method: "GET",
      url: "/npm/@demo/pkg/1.1.0"
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      blocked: true,
      artifactId: "artifact-1",
      packageName: "@demo/pkg",
      requestedRange: "1.1.0",
      status: "blocked",
      score: 99
    });
  });

  it("returns not found for invalid scoped tarball names", async () => {
    const app = createTestApp();

    const response = await app.inject({
      method: "GET",
      url: "/npm/@demo/pkg/-/invalid-name.tgz"
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ message: "Tarball not found" });
  });
});

const createTestApp = (overrides?: Partial<RouteUseCases>) => {
  const app = Fastify();
  trackedApps.push(app);

  registerNpmRegistryRoutes(app, testDeps, {
    searchArtifacts: {} as never,
    getArtifactDetails: {} as never,
    getDashboard: {} as never,
    createApproval: {} as never,
    listApprovals: {} as never,
    analyzeArtifact: {} as never,
    resolveNpm: {} as never,
    getNpmPackument: {
      execute: async () => ({
        name: "demo-pkg",
        "dist-tags": { latest: "1.0.0" },
        versions: {}
      })
    } as never,
    getNpmManifest: {
      execute: async () => ({
        kind: "allowed" as const,
        manifest: {
          name: "demo-pkg",
          version: "1.0.0",
          dist: { tarball: "http://localhost/npm/demo-pkg/-/demo-pkg-1.0.0.tgz" }
        }
      })
    } as never,
    downloadNpmTarball: {
      execute: async () => ({
        kind: "allowed" as const,
        artifact: {
          content: new TextEncoder().encode("package"),
          sourceUrl: "https://registry.local/demo-pkg/-/demo-pkg-1.0.0.tgz"
        }
      })
    } as never,
    resolvePython: {} as never,
    resolveDocker: {} as never,
    ...overrides
  });

  return app;
};

const trackedApps: Array<ReturnType<typeof Fastify>> = [];

const testDeps = {
  features: {
    npm: true,
    python: true,
    docker: true
  },
  platformConfigs: {
    get: async () => ({
      mode: "enforce" as const,
      updatedAt: "2026-03-31T12:00:00.000Z",
      updatedBy: "admin@gatekeeper.local"
    }),
    saveMode: async () => ({
      mode: "enforce" as const,
      updatedAt: "2026-03-31T12:00:00.000Z",
      updatedBy: "admin@gatekeeper.local"
    })
  }
} as ApiDependencies;
