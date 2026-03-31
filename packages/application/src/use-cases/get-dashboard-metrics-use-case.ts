import type {
  DashboardMetricsDto,
  DashboardEcosystemMetricsDto,
  DashboardRecentRequestDto,
  DashboardRequestMetricsDto,
  DashboardRiskyArtifactDto
} from "../dto/dashboard-metrics.js";
import type { ArtifactLatestStateDto } from "../dto/artifact-latest-state.js";
import type { ApprovalRequestRepository } from "../ports/approval-request-repository.js";
import type { ArtifactRepository } from "../ports/artifact-repository.js";
import { indexArtifactLatestStates } from "../services/artifact-latest-state-mapper.js";
import { toArtifactStateReferenceDto } from "../services/artifact-state-reference-mapper.js";

export class GetDashboardMetricsUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly requests: ApprovalRequestRepository
  ) {}

  async execute(): Promise<DashboardMetricsDto> {
    const states = await this.artifacts.listLatestStates();
    const stateById = indexArtifactLatestStates(states);
    const requests = await this.requests.list();
    return {
      totalArtifacts: states.length,
      approved: states.filter((item) => item.decision?.effectiveStatus === "approved").length,
      warned: states.filter((item) => item.decision?.effectiveStatus === "warn").length,
      blocked: states.filter((item) => item.decision?.effectiveStatus === "blocked").length,
      wouldBlockInEnforce: states.filter((item) => item.decision?.status === "blocked").length,
      ecosystems: buildEcosystemMetrics(states),
      scanStatuses: buildScanStatusMetrics(states),
      requests: buildRequestMetrics(requests),
      recentRiskyArtifacts: buildRiskyArtifacts(states),
      attentionRequiredArtifacts: buildAttentionRequiredArtifacts(states),
      wouldBlockArtifacts: buildWouldBlockArtifacts(states),
      recentRequests: buildRecentRequests(stateById, requests)
    };
  }
}

const buildEcosystemMetrics = (
  states: ArtifactLatestStateDto[]
): DashboardEcosystemMetricsDto[] =>
  ["npm", "python", "docker"].map((type) => {
    const items = states.filter((item) => item.type === type);
    return {
      type,
      total: items.length,
      risky: items.filter((item) => isRiskStatus(item.decision?.effectiveStatus)).length,
      blocked: items.filter((item) => item.decision?.effectiveStatus === "blocked").length,
      pendingScans: items.filter((item) => item.analysisSummary.scanStatus === "pending").length
    };
  });

const buildScanStatusMetrics = (states: ArtifactLatestStateDto[]) => ({
  pending: states.filter((item) => item.analysisSummary.scanStatus === "pending").length,
  completed: states.filter((item) => item.analysisSummary.scanStatus === "completed").length,
  unavailable: states.filter((item) => item.analysisSummary.scanStatus === "unavailable").length
});

const buildRequestMetrics = (
  requests: Awaited<ReturnType<ApprovalRequestRepository["list"]>>
): DashboardRequestMetricsDto => ({
  pending: requests.filter((request) => request.status === "pending").length,
  approved: requests.filter((request) => request.status === "approved").length,
  rejected: requests.filter((request) => request.status === "rejected").length
});

const buildRiskyArtifacts = (states: ArtifactLatestStateDto[]): DashboardRiskyArtifactDto[] =>
  states
    .map(toRiskyArtifact)
    .filter(isRiskyArtifact)
    .slice(0, 5);

const buildAttentionRequiredArtifacts = (states: ArtifactLatestStateDto[]): DashboardRiskyArtifactDto[] =>
  states
    .filter((state) => state.analysisSummary.scanStatus === "pending" || state.analysisSummary.scanStatus === "unavailable")
    .map(toRiskyArtifactFromState)
    .slice(0, 5);

const buildWouldBlockArtifacts = (states: ArtifactLatestStateDto[]): DashboardRiskyArtifactDto[] =>
  states
    .filter((state) => (state.decision?.status ?? "approved") === "blocked")
    .map(toRiskyArtifactFromState)
    .slice(0, 5);

const toRiskyArtifact = (
  state: ArtifactLatestStateDto
): DashboardRiskyArtifactDto | null => {
  const effectiveStatus = state.decision?.effectiveStatus ?? "approved";
  if (!["warn", "review", "blocked"].includes(effectiveStatus)) return null;
  return toRiskyArtifactFromState(state);
};

const toRiskyArtifactFromState = (
  state: ArtifactLatestStateDto
): DashboardRiskyArtifactDto => {
  const effectiveStatus = state.decision?.effectiveStatus ?? "approved";
  return {
    id: state.id,
    catalogKey: state.catalogKey,
    name: state.displayName,
    type: state.type,
    requestedVersionOrTag: state.requestedVersionOrTag,
    resolvedVersionOrDigest: state.resolvedVersionOrDigest,
    effectiveStatus,
    scanStatus: state.analysisSummary.scanStatus,
    wouldBlockInEnforce: (state.decision?.status ?? "approved") === "blocked"
  };
};

const buildRecentRequests = (
  stateById: Record<string, ArtifactLatestStateDto>,
  requests: Awaited<ReturnType<ApprovalRequestRepository["list"]>>
): DashboardRecentRequestDto[] =>
  requests.slice(0, 5).map((request) => toRecentRequest(stateById[request.artifactId], request));

const toRecentRequest = (
  state: ArtifactLatestStateDto | undefined,
  request: Awaited<ReturnType<ApprovalRequestRepository["list"]>>[number]
) => {
  return {
    id: request.id,
    artifactId: request.artifactId,
    artifact: toArtifactStateReferenceDto(state),
    status: request.status,
    requestedBy: request.requestedBy,
    reviewedBy: request.reviewedBy
  };
};

const isRiskyArtifact = (
  artifact: DashboardRiskyArtifactDto | null
): artifact is DashboardRiskyArtifactDto => artifact !== null;

const isRiskStatus = (status?: string | null) =>
  status === "warn" || status === "review" || status === "blocked";
