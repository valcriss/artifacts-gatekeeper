import type {
  ArtifactCacheInvalidator,
  AuditLogRepository,
  CurrentUserProvider,
  DecisionRepository,
  OverrideDecisionRepository
} from "../index.js";
import type { DecisionStatus } from "@gatekeeper/domain";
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

const overrideScore = (status: DecisionStatus) => (status === "blocked" ? 100 : 0);

const manualOverride = (input: {
  artifactId: string;
  status: DecisionStatus;
  reason: string;
}) => ({
  artifactId: input.artifactId,
  status: input.status,
  effectiveStatus: input.status,
  mode: "enforce" as const,
  score: overrideScore(input.status),
  breakdown: zeroBreakdown(),
  reasons: [{ code: "manual-override", message: input.reason, blocking: input.status === "blocked" }],
  source: "override" as const
});

export class OverrideArtifactDecisionUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly currentUser: CurrentUserProvider,
    private readonly auditLogs: AuditLogRepository,
    private readonly overrides: OverrideDecisionRepository,
    private readonly cacheInvalidator?: ArtifactCacheInvalidator
  ) {}

  async execute(input: { artifactId: string; status: DecisionStatus; reason: string }) {
    const user = await this.currentUser.getCurrentUser();
    const decision = await this.decisions.save(manualOverride(input));
    const override = await this.overrides.create({ ...input, createdBy: user.email });
    await this.recordOverride(user.email, input);
    await this.cacheInvalidator?.invalidate(input.artifactId);
    this.logOverride(user.email, input);
    return toArtifactAdminDecisionDto(decision, override);
  }

  private recordOverride(
    actorEmail: string,
    input: { artifactId: string; status: DecisionStatus; reason: string }
  ) {
    return this.auditLogs.record({
      actorEmail,
      action: "artifact.overridden",
      targetType: "artifact",
      targetId: input.artifactId,
      payload: { status: input.status, reason: input.reason }
    });
  }

  private logOverride(
    actorEmail: string,
    input: { artifactId: string; status: DecisionStatus }
  ) {
    console.info(JSON.stringify({ scope: "override", event: "override.applied", actorEmail, artifactId: input.artifactId, status: input.status }));
  }
}
