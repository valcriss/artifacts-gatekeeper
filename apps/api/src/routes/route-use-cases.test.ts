import { describe, expect, it, vi } from "vitest";
import {
  AnalyzeArtifactUseCase,
  ArtifactCacheInvalidator,
  RefreshArtifactMetadataUseCase,
  ResolveAndDecideNpmArtifactUseCase
} from "@gatekeeper/application";
import { HeuristicAnalysisAdapter } from "@gatekeeper/infrastructure";
import {
  createCacheInvalidator,
  createMetadataRefreshUseCase,
  createRouteUseCases,
  readCurrentMode
} from "./route-use-cases.js";
import type { ApiDependencies } from "../types.js";

const createDeps = (): ApiDependencies => ({
  artifacts: {
    findById: vi.fn(),
    findLatestStateById: vi.fn(),
    findByCatalogKey: vi.fn(),
    save: vi.fn(),
    search: vi.fn(),
    searchPage: vi.fn(),
    searchPageLatestState: vi.fn(),
    searchPageWithLatestDecision: vi.fn(),
    listLatestStatesByIds: vi.fn(),
    listLatestStates: vi.fn(),
    listWithLatestDecision: vi.fn()
  },
  artifactFiles: {
    listByArtifactId: vi.fn(),
    replaceForArtifact: vi.fn()
  },
  decisions: {
    findLatestByArtifactId: vi.fn(),
    findLatestByArtifactIds: vi.fn(),
    listByArtifactId: vi.fn(),
    save: vi.fn()
  },
  requests: {
    create: vi.fn(),
    findById: vi.fn(),
    list: vi.fn(),
    listByRequestedBy: vi.fn(),
    listByArtifactId: vi.fn(),
    review: vi.fn()
  },
  analyses: {
    create: vi.fn(),
    listByArtifactId: vi.fn()
  },
  overrides: {
    create: vi.fn(),
    listByArtifactId: vi.fn()
  },
  scoringConfigs: {
    getActive: vi.fn(),
    listVersions: vi.fn(),
    save: vi.fn()
  },
  auditLogs: {
    record: vi.fn(),
    listForTarget: vi.fn()
  },
  metadataCache: {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn()
  },
  decisionCache: {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn()
  },
  resolutionCache: {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn()
  },
  npmRegistry: {
    getPackageMetadata: vi.fn(),
    downloadPackageVersion: vi.fn()
  },
  pythonRegistry: {
    getPackageMetadata: vi.fn()
  },
  dockerRegistry: {
    resolveTag: vi.fn()
  },
  scheduler: {
    enqueue: vi.fn()
  },
  platformConfigs: {
    get: vi.fn(async () => null),
    saveMode: vi.fn()
  },
  authService: {
    verifyCredentials: vi.fn()
  },
  sessionTokens: {
    sign: vi.fn()
  },
  health: {
    database: vi.fn(),
    redis: vi.fn(),
    scheduler: vi.fn(),
    trivy: vi.fn()
  },
  npmAnalyzer: undefined,
  mode: "observation",
  features: {
    npm: true,
    python: true,
    docker: true
  }
});

describe("route use case composition", () => {
  it("reuses shared caches and registry-backed analyzer across analyze and npm resolve", () => {
    const deps = createDeps();
    const routeUseCases = createRouteUseCases(deps);

    expect(routeUseCases.analyzeArtifact).toBeInstanceOf(AnalyzeArtifactUseCase);
    expect(routeUseCases.resolveNpm).toBeInstanceOf(ResolveAndDecideNpmArtifactUseCase);
    expect((routeUseCases.analyzeArtifact as unknown as { caches: unknown }).caches).toEqual({
      metadata: deps.metadataCache,
      decision: deps.decisionCache,
      resolution: deps.resolutionCache
    });
    expect((routeUseCases.resolveNpm as unknown as { caches: unknown }).caches).toEqual({
      metadata: deps.metadataCache,
      decision: deps.decisionCache,
      resolution: deps.resolutionCache
    });
    expect(
      (routeUseCases.analyzeArtifact as unknown as { analyzer: unknown }).analyzer
    ).toBeInstanceOf(HeuristicAnalysisAdapter);
    expect(
      (routeUseCases.resolveNpm as unknown as { analyzer: unknown }).analyzer
    ).toBeInstanceOf(HeuristicAnalysisAdapter);
  });

  it("builds refresh and cache invalidation helpers from the same dependency graph", () => {
    const deps = createDeps();
    const refreshUseCase = createMetadataRefreshUseCase(deps);
    const invalidator = createCacheInvalidator(deps);

    expect(refreshUseCase).toBeInstanceOf(RefreshArtifactMetadataUseCase);
    expect(invalidator).toBeInstanceOf(ArtifactCacheInvalidator);
    expect((refreshUseCase as unknown as { metadataCache: unknown }).metadataCache).toBe(
      deps.metadataCache
    );
    expect((refreshUseCase as unknown as { decisionCache: unknown }).decisionCache).toBe(
      deps.decisionCache
    );
    expect((refreshUseCase as unknown as { resolutionCache: unknown }).resolutionCache).toBe(
      deps.resolutionCache
    );
  });

  it("reads the current mode from persisted platform config with env fallback", async () => {
    const deps = createDeps();
    deps.platformConfigs.get = vi.fn(async () => ({
      mode: "enforce",
      updatedAt: "2026-03-31T09:00:00.000Z",
      updatedBy: "admin@gatekeeper.local"
    }));

    await expect(readCurrentMode(deps)).resolves.toBe("enforce");
    await expect(readCurrentMode(createDeps())).resolves.toBe("observation");
  });

  it("reuses an injected npm analyzer when one is provided", () => {
    const deps = createDeps();
    const injectedAnalyzer = { analyze: vi.fn() };
    deps.npmAnalyzer = injectedAnalyzer as never;

    const routeUseCases = createRouteUseCases(deps);

    expect((routeUseCases.analyzeArtifact as unknown as { analyzer: unknown }).analyzer).toBe(
      injectedAnalyzer
    );
    expect((routeUseCases.resolveNpm as unknown as { analyzer: unknown }).analyzer).toBe(
      injectedAnalyzer
    );
  });
});
