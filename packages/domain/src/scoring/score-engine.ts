import type {
  ArtifactDecision,
  DecisionStatus,
  GatekeeperMode,
  RiskReason,
  ScoreBreakdown,
  ScoringPolicy
} from "../artifact/types.js";

const sumBreakdown = (breakdown: ScoreBreakdown, weights: ScoreBreakdown) =>
  Object.entries(breakdown).reduce((total, [key, value]) => {
    const weight = weights[key as keyof ScoreBreakdown];
    return total + Math.round(value * (weight / 100));
  }, 0);

export const hasBlockingReason = (reasons: RiskReason[]) =>
  reasons.some((reason) => reason.blocking);

export const statusFromScore = (
  score: number,
  thresholds: ScoringPolicy["thresholds"]
): DecisionStatus => {
  if (score >= thresholds.block) return "blocked";
  if (score >= thresholds.review) return "review";
  if (score >= thresholds.warn) return "warn";
  return "approved";
};

export const effectiveStatusForMode = (
  status: DecisionStatus,
  mode: GatekeeperMode
): DecisionStatus => {
  if (mode === "enforce") return status;
  if (mode === "warn" && status === "blocked") return "warn";
  if (mode === "observation") return "approved";
  return status;
};

export const buildDecision = (
  artifactId: string,
  breakdown: ScoreBreakdown,
  reasons: RiskReason[],
  policy: ScoringPolicy,
  mode: GatekeeperMode
): ArtifactDecision =>
  createDecision(
    artifactId,
    breakdown,
    reasons,
    mode,
    sumBreakdown(breakdown, policy.weights),
    policy.thresholds
  );

const createDecision = (
  artifactId: string,
  breakdown: ScoreBreakdown,
  reasons: RiskReason[],
  mode: GatekeeperMode,
  score: number,
  thresholds: ScoringPolicy["thresholds"]
): ArtifactDecision => {
  const status = hasBlockingReason(reasons) ? "blocked" : statusFromScore(score, thresholds);
  return buildDecisionPayload(artifactId, breakdown, reasons, mode, score, status);
};

const buildDecisionPayload = (
  artifactId: string,
  breakdown: ScoreBreakdown,
  reasons: RiskReason[],
  mode: GatekeeperMode,
  score: number,
  status: DecisionStatus
): ArtifactDecision => ({
  artifactId,
  status,
  effectiveStatus: effectiveStatusForMode(status, mode),
  mode,
  score,
  breakdown,
  reasons,
  source: "analysis"
});
