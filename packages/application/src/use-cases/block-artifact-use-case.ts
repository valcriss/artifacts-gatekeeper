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

const manualBlock = (artifactId: string, reason: string) => ({
  artifactId,
  status: "blocked" as const,
  effectiveStatus: "blocked" as const,
  mode: "enforce" as const,
  score: 100,
  breakdown: zeroBreakdown(),
  reasons: [{ code: "manual-block", message: reason, blocking: true }],
  source: "override" as const
});

export class BlockArtifactUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly currentUser: CurrentUserProvider,
    private readonly auditLogs: AuditLogRepository,
    private readonly overrides: OverrideDecisionRepository,
    private readonly cacheInvalidator?: ArtifactCacheInvalidator
  ) {}

  async execute(artifactId: string, reason = "Manually blocked by admin") {
    const user = await this.currentUser.getCurrentUser();
    const decision = await this.decisions.save(manualBlock(artifactId, reason));
    const override = await this.overrides.create({
      artifactId,
      status: "blocked",
      reason,
      createdBy: user.email
    });
    await this.recordBlock(user.email, artifactId, reason);
    await this.cacheInvalidator?.invalidate(artifactId);
    this.logBlock(user.email, artifactId);
    return toArtifactAdminDecisionDto(decision, override);
  }

  private recordBlock(actorEmail: string, artifactId: string, reason: string) {
    return this.auditLogs.record({
      actorEmail,
      action: "artifact.blocked",
      targetType: "artifact",
      targetId: artifactId,
      payload: { reason }
    });
  }

  private logBlock(actorEmail: string, artifactId: string) {
    console.info(JSON.stringify({ scope: "override", event: "override.applied", actorEmail, artifactId, status: "blocked" }));
  }
}
