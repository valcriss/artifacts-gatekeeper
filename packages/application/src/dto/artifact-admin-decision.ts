import type { DecisionStatus, GatekeeperMode, RiskReason, ScoreBreakdown } from "@gatekeeper/domain";

export interface ArtifactAdminDecisionDto {
  artifactId: string;
  status: DecisionStatus;
  effectiveStatus: DecisionStatus;
  mode: GatekeeperMode;
  score: number;
  source: string;
  breakdown: ScoreBreakdown;
  reasons: RiskReason[];
  override: {
    status: DecisionStatus;
    reason: string;
    createdBy: string;
    createdAt?: string;
  };
}
