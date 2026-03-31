import type {
  ArtifactCacheInvalidator,
  AuditLogRepository,
  CurrentUserProvider,
  DecisionRepository,
  OverrideDecisionRepository
} from "../index.js";
import { toArtifactAdminDecisionDto } from "../services/artifact-admin-decision-mapper.js";

const zeroBreakdown = () => ({
  vulnerabilities: 0,
  supplyChain: 0,
  provenance: 0,
  freshness: 0,
  maintenance: 0,
  reputation: 0,
  hygiene: 0
});

const manualApproval = (artifactId: string, reason: string) => ({
  artifactId,
  status: "approved" as const,
  effectiveStatus: "approved" as const,
  mode: "enforce" as const,
  score: 0,
  breakdown: zeroBreakdown(),
  reasons: [{ code: "manual-approval", message: reason, blocking: false }],
  source: "override" as const
});

export class ApproveArtifactUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly currentUser: CurrentUserProvider,
    private readonly auditLogs: AuditLogRepository,
    private readonly overrides: OverrideDecisionRepository,
    private readonly cacheInvalidator?: ArtifactCacheInvalidator
  ) {}

  async execute(artifactId: string, reason = "Manually approved by admin") {
    const user = await this.currentUser.getCurrentUser();
    const decision = await this.decisions.save(manualApproval(artifactId, reason));
    const override = await this.overrides.create({
      artifactId,
      status: "approved",
      reason,
      createdBy: user.email
    });
    await this.recordApproval(user.email, artifactId, reason);
    await this.cacheInvalidator?.invalidate(artifactId);
    this.logApproval(user.email, artifactId);
    return toArtifactAdminDecisionDto(decision, override);
  }

  private recordApproval(actorEmail: string, artifactId: string, reason: string) {
    return this.auditLogs.record({
      actorEmail,
      action: "artifact.approved",
      targetType: "artifact",
      targetId: artifactId,
      payload: { reason }
    });
  }

  private logApproval(actorEmail: string, artifactId: string) {
    console.info(JSON.stringify({ scope: "override", event: "override.applied", actorEmail, artifactId, status: "approved" }));
  }
}
