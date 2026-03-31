import type { ScoreBreakdown, ScoringPolicy } from "../artifact/types.js";

export const defaultWeights: ScoreBreakdown = {
  vulnerabilities: 25,
  supplyChain: 20,
  provenance: 15,
  freshness: 10,
  maintenance: 10,
  reputation: 10,
  hygiene: 10
};

export const defaultPolicy: ScoringPolicy = {
  weights: defaultWeights,
  thresholds: {
    warn: 40,
    review: 60,
    block: 80
  }
};

