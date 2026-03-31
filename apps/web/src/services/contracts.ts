import type {
  AnalyzeArtifactResultDto,
  ApprovalRequestReviewResultDto,
  ApprovalRequestViewDto,
  ArtifactAdminDecisionDto,
  ArtifactDetailsDto,
  ArtifactListItemDto,
  AuthSessionDto,
  AuthUserDto,
  DashboardMetricsDto,
  HealthStatusDto,
  PlatformConfigDto,
  RefreshArtifactMetadataResultDto,
  ScoringConfigSnapshotDto,
  ScoringConfigViewDto
} from "@gatekeeper/application/public-contracts";

export type AuthUser = AuthUserDto;
export type AuthSession = AuthSessionDto;
export type ArtifactListItem = ArtifactListItemDto;
export type ArtifactDetails = ArtifactDetailsDto;
export type ArtifactListResponse = {
  items: ArtifactListItemDto[];
  total: number;
  page: number;
  limit: number;
};
export type DashboardMetrics = DashboardMetricsDto;
export type DashboardRiskyArtifact = DashboardMetricsDto["recentRiskyArtifacts"][number];
export type DashboardRecentRequest = DashboardMetricsDto["recentRequests"][number];
export type HealthStatus = HealthStatusDto;
export type PlatformConfig = PlatformConfigDto;
export type ApprovalRequestView = ApprovalRequestViewDto;
export type ArtifactAdminDecision = ArtifactAdminDecisionDto;
export type ApprovalRequestReviewResult = ApprovalRequestReviewResultDto;
export type ScoringConfigSnapshot = ScoringConfigSnapshotDto;
export type ScoringConfigView = ScoringConfigViewDto;
export type AnalyzeArtifactResult = AnalyzeArtifactResultDto;
export type RefreshArtifactMetadataResult = RefreshArtifactMetadataResultDto;
