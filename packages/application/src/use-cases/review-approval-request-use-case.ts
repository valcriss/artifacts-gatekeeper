import {
  ApproveArtifactUseCase,
  type ArtifactCacheInvalidator,
  type ApprovalRequestRepository,
  type ArtifactRepository,
  type AuditLogRepository,
  type CurrentUserProvider,
  type DecisionRepository,
  type OverrideDecisionRepository
} from "../index.js";
import type { ApprovalRequestReviewResultDto } from "../dto/approval-request-review-result.js";
import { toApprovalRequestViewDto } from "../services/approval-request-view-mapper.js";

const rejectPayload = (artifactId: string, reviewComment: string) => ({
  artifactId,
  action: "request.rejected",
  payload: { reviewComment }
});

const toReviewedDecision = (
  artifactId: string,
  status: "approved" | "rejected"
) => ({ artifactId, status });

export class ReviewApprovalRequestUseCase {
  constructor(
    private readonly requests: ApprovalRequestRepository,
    private readonly artifacts: ArtifactRepository,
    private readonly decisions: DecisionRepository,
    private readonly currentUser: CurrentUserProvider,
    private readonly auditLogs: AuditLogRepository,
    private readonly overrides: OverrideDecisionRepository,
    private readonly cacheInvalidator?: ArtifactCacheInvalidator
  ) {}

  async execute(input: {
    requestId: string;
    status: "approved" | "rejected";
    reviewComment?: string;
  }): Promise<ApprovalRequestReviewResultDto> {
    const user = await this.currentUser.getCurrentUser();
    const reviewed = await this.reviewRequest(input, user.email);
    const artifactDecision = await this.syncArtifactDecision(
      user.email,
      toReviewedDecision(reviewed.artifactId, input.status),
      input.reviewComment
    );
    this.logReview(user.email, reviewed.artifactId, input.status);
    const artifact = await this.artifacts.findLatestStateById(reviewed.artifactId);
    return {
      request: toApprovalRequestViewDto(reviewed, artifact),
      artifactDecision: artifactDecision ?? null
    };
  }

  private reviewRequest(
    input: { requestId: string; status: "approved" | "rejected"; reviewComment?: string },
    reviewedBy: string
  ) {
    return this.getExistingRequest(input.requestId).then(() =>
      this.requests.review(input.requestId, input.status, reviewedBy, input.reviewComment)
    );
  }

  private async getExistingRequest(requestId: string) {
    const request = await this.requests.findById(requestId);
    if (!request) throw new Error("Approval request not found");
    return request;
  }

  private async syncArtifactDecision(
    actorEmail: string,
    request: { artifactId: string; status: "approved" | "rejected" },
    reviewComment?: string
  ) {
    if (request.status === "approved") return this.approveArtifact(request.artifactId, reviewComment);
    await this.auditReject(actorEmail, request.artifactId, reviewComment);
    return null;
  }

  private approveArtifact(artifactId: string, reviewComment?: string) {
    return new ApproveArtifactUseCase(
      this.decisions,
      this.currentUser,
      this.auditLogs,
      this.overrides,
      this.cacheInvalidator
    ).execute(artifactId, reviewComment ?? "Approved from request workflow");
  }

  private auditReject(actorEmail: string, artifactId: string, reviewComment?: string) {
    const details = rejectPayload(artifactId, reviewComment ?? "Rejected");
    return this.auditLogs.record({
      actorEmail,
      action: details.action,
      targetType: "artifact",
      targetId: details.artifactId,
      payload: details.payload
    });
  }

  private logReview(actorEmail: string, artifactId: string, status: "approved" | "rejected") {
    console.info(JSON.stringify({ scope: "request", event: "request.reviewed", actorEmail, artifactId, status }));
  }
}
