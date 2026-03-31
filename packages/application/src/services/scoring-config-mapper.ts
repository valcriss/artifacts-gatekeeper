import type { VersionedScoringPolicy } from "../ports/scoring-config-repository.js";
import type {
  ScoringConfigSnapshotDto,
  ScoringConfigViewDto
} from "../dto/scoring-config-view.js";
import type { ScoreBreakdown } from "@gatekeeper/domain";

export const toScoringConfigSnapshotDto = (
  config: VersionedScoringPolicy
): ScoringConfigSnapshotDto => ({
  version: config.version,
  createdBy: config.createdBy ?? null,
  createdAt: config.createdAt ?? null,
  weights: config.policy.weights,
  thresholds: config.policy.thresholds
});

export const toScoringConfigViewDto = (input: {
  active: VersionedScoringPolicy;
  history: VersionedScoringPolicy[];
  insights: ScoringConfigViewDto["insights"];
}): ScoringConfigViewDto => ({
  active: toScoringConfigSnapshotDto(input.active),
  history: input.history.map(toScoringConfigSnapshotDto),
  insights: input.insights
});

export const emptyCriteriaImpact = (): ScoreBreakdown => ({
  vulnerabilities: 0,
  supplyChain: 0,
  provenance: 0,
  freshness: 0,
  maintenance: 0,
  reputation: 0,
  hygiene: 0
});
