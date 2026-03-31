import type { ArtifactDecision, DecisionStatus } from "@gatekeeper/domain";
import type { ArtifactAdminDecisionDto } from "../dto/artifact-admin-decision.js";

export const toArtifactAdminDecisionDto = (
  decision: ArtifactDecision,
  override: {
    status: DecisionStatus;
    reason: string;
    createdBy: string;
    createdAt?: string;
  }
): ArtifactAdminDecisionDto => ({
  artifactId: decision.artifactId,
  status: decision.status,
  effectiveStatus: decision.effectiveStatus,
  mode: decision.mode,
  score: decision.score,
  source: decision.source,
  breakdown: decision.breakdown,
  reasons: decision.reasons,
  override
});
