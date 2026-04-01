import {
  AnalyzeArtifactUseCase,
  ArtifactCacheInvalidator,
  CreateApprovalRequestUseCase,
  DownloadApprovedNpmTarballUseCase,
  GetArtifactDetailsUseCase,
  GetDashboardMetricsUseCase,
  GetNpmPackageManifestUseCase,
  GetNpmPackumentUseCase,
  ListApprovalRequestsUseCase,
  RefreshArtifactMetadataUseCase,
  ResolveAndDecideNpmArtifactUseCase,
  ResolveDockerArtifactUseCase,
  ResolvePythonArtifactUseCase,
  SearchArtifactsUseCase,
  UpdateScoringConfigUseCase
} from "@gatekeeper/application";
import { HeuristicAnalysisAdapter, RequestCurrentUserProvider } from "@gatekeeper/infrastructure";
import type { FastifyRequest } from "fastify";
import type { ApiDependencies } from "../types.js";

export interface RouteUseCases {
  searchArtifacts: SearchArtifactsUseCase;
  getArtifactDetails: GetArtifactDetailsUseCase;
  getDashboard: GetDashboardMetricsUseCase;
  createApproval: CreateApprovalRequestUseCase;
  listApprovals: ListApprovalRequestsUseCase;
  analyzeArtifact: AnalyzeArtifactUseCase;
  resolveNpm: ResolveAndDecideNpmArtifactUseCase;
  getNpmPackument: GetNpmPackumentUseCase;
  getNpmManifest: GetNpmPackageManifestUseCase;
  downloadNpmTarball: DownloadApprovedNpmTarballUseCase;
  resolvePython: ResolvePythonArtifactUseCase;
  resolveDocker: ResolveDockerArtifactUseCase;
}

export const createRouteUseCases = (deps: ApiDependencies): RouteUseCases => ({
  ...createCoreRouteUseCases(deps),
  resolvePython: createPythonResolveUseCase(deps),
  resolveDocker: createDockerResolveUseCase(deps)
});

const createCoreRouteUseCases = (deps: ApiDependencies) => {
  const npmResolve = createNpmResolveUseCase(deps);
  return {
  searchArtifacts: new SearchArtifactsUseCase(deps.artifacts),
  getArtifactDetails: createDetailUseCase(deps),
  getDashboard: new GetDashboardMetricsUseCase(deps.artifacts, deps.requests),
  createApproval: new CreateApprovalRequestUseCase(deps.requests),
  listApprovals: new ListApprovalRequestsUseCase(deps.requests, deps.artifacts),
  analyzeArtifact: createAnalyzeUseCase(deps),
  resolveNpm: npmResolve,
  getNpmPackument: new GetNpmPackumentUseCase(deps.npmRegistry, npmResolve),
  getNpmManifest: new GetNpmPackageManifestUseCase(npmResolve),
  downloadNpmTarball: new DownloadApprovedNpmTarballUseCase(
    npmResolve,
    deps.npmRegistry
  )
  };
};

export const createCacheInvalidator = (deps: ApiDependencies) =>
  new ArtifactCacheInvalidator(
    deps.artifacts,
    deps.metadataCache,
    deps.decisionCache,
    deps.resolutionCache
  );

export const createMetadataRefreshUseCase = (deps: ApiDependencies) =>
  new RefreshArtifactMetadataUseCase(
    deps.artifacts,
    deps.artifactFiles,
    deps.npmRegistry,
    deps.pythonRegistry,
    deps.dockerRegistry,
    deps.metadataCache,
    deps.decisionCache,
    deps.resolutionCache,
    deps.scheduler
  );

export const createUpdateScoringUseCase = (
  deps: ApiDependencies,
  request: FastifyRequest
) =>
  new UpdateScoringConfigUseCase(
    deps.scoringConfigs,
    new RequestCurrentUserProvider(request.currentUser!),
    deps.auditLogs,
    deps.scheduler
  );

export const readCurrentMode = async (
  deps: ApiDependencies
): Promise<"observation" | "warn" | "enforce"> => {
  const current = await deps.platformConfigs.get();
  const mode = current?.mode ?? deps.mode;
  console.info(JSON.stringify({
    scope: "platform",
    event: "platform.mode.read",
    source: current ? "database" : "environment",
    mode,
    updatedBy: current?.updatedBy ?? null
  }));
  return mode;
};

const createSharedCaches = (deps: ApiDependencies) => ({
  metadata: deps.metadataCache,
  decision: deps.decisionCache,
  resolution: deps.resolutionCache
});

const createNpmAnalyzer = (deps: ApiDependencies) =>
  deps.npmAnalyzer ?? new HeuristicAnalysisAdapter(deps.npmRegistry);

const createAnalyzeUseCase = (deps: ApiDependencies) =>
  new AnalyzeArtifactUseCase(
    deps.artifacts,
    deps.decisions,
    deps.scoringConfigs,
    createNpmAnalyzer(deps),
    deps.mode,
    deps.analyses,
    createSharedCaches(deps),
    deps.npmRegistry
  );

const createDetailUseCase = (deps: ApiDependencies) =>
  new GetArtifactDetailsUseCase(
    deps.artifacts,
    deps.decisions,
    deps.requests,
    deps.analyses,
    deps.artifactFiles,
    deps.auditLogs,
    deps.overrides
  );

const createNpmResolveUseCase = (deps: ApiDependencies) =>
  new ResolveAndDecideNpmArtifactUseCase(
    deps.artifacts,
    deps.decisions,
    deps.scoringConfigs,
    createNpmAnalyzer(deps),
    deps.analyses,
    deps.npmRegistry,
    createSharedCaches(deps),
    deps.scheduler
  );

const createPythonResolveUseCase = (deps: ApiDependencies) =>
  new ResolvePythonArtifactUseCase(
    deps.artifacts,
    deps.artifactFiles,
    deps.decisions,
    deps.scoringConfigs,
    deps.analyses,
    deps.pythonRegistry,
    createSharedCaches(deps)
  );

const createDockerResolveUseCase = (deps: ApiDependencies) =>
  new ResolveDockerArtifactUseCase(
    deps.artifacts,
    deps.decisions,
    deps.scoringConfigs,
    deps.analyses,
    deps.dockerRegistry,
    createSharedCaches(deps),
    deps.scheduler
  );
