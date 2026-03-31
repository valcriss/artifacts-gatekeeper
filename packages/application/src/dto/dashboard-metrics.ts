import type { ArtifactLatestStateDto } from "./artifact-latest-state.js";
import type { ArtifactStateReferenceDto } from "./artifact-state-reference.js";

export interface DashboardRiskyArtifactDto {
  id: ArtifactLatestStateDto["id"];
  catalogKey: ArtifactLatestStateDto["catalogKey"];
  name: ArtifactLatestStateDto["displayName"];
  type: ArtifactLatestStateDto["type"];
  requestedVersionOrTag: ArtifactLatestStateDto["requestedVersionOrTag"];
  resolvedVersionOrDigest: ArtifactLatestStateDto["resolvedVersionOrDigest"];
  effectiveStatus: string;
  scanStatus: string;
  wouldBlockInEnforce: boolean;
}

export interface DashboardRecentRequestDto {
  id: string;
  artifactId: string;
  artifact: ArtifactStateReferenceDto | null;
  status: string;
  requestedBy: string;
  reviewedBy?: string;
}

export interface DashboardEcosystemMetricsDto {
  type: ArtifactLatestStateDto["type"];
  total: number;
  risky: number;
  blocked: number;
  pendingScans: number;
}

export interface DashboardScanStatusMetricsDto {
  pending: number;
  completed: number;
  unavailable: number;
}

export interface DashboardRequestMetricsDto {
  pending: number;
  approved: number;
  rejected: number;
}

export interface DashboardMetricsDto {
  totalArtifacts: number;
  approved: number;
  warned: number;
  blocked: number;
  wouldBlockInEnforce: number;
  ecosystems: DashboardEcosystemMetricsDto[];
  scanStatuses: DashboardScanStatusMetricsDto;
  requests: DashboardRequestMetricsDto;
  recentRiskyArtifacts: DashboardRiskyArtifactDto[];
  attentionRequiredArtifacts: DashboardRiskyArtifactDto[];
  wouldBlockArtifacts: DashboardRiskyArtifactDto[];
  recentRequests: DashboardRecentRequestDto[];
}
