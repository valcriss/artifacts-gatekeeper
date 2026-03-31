import type { ApprovalRequestViewDto } from "./approval-request-view.js";
import type { ArtifactAdminDecisionDto } from "./artifact-admin-decision.js";

export interface ApprovalRequestReviewResultDto {
  request: ApprovalRequestViewDto;
  artifactDecision: ArtifactAdminDecisionDto | null;
}
