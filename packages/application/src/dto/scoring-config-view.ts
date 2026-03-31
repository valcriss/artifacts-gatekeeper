import type { ScoringPolicy } from "@gatekeeper/domain";
import type { ScoreBreakdown } from "@gatekeeper/domain";

export interface ScoringConfigSnapshotDto {
  version: number;
  createdBy: string | null;
  createdAt: string | null;
  weights: ScoringPolicy["weights"];
  thresholds: ScoringPolicy["thresholds"];
}

export interface ScoringConfigViewDto {
  active: ScoringConfigSnapshotDto;
  history: ScoringConfigSnapshotDto[];
  insights: {
    preview: {
      sampleSize: number;
      approved: number;
      warn: number;
      review: number;
      blocked: number;
    };
    commonPenalties: Array<{
      code: string;
      message: string;
      count: number;
      blocking: boolean;
    }>;
    criteriaImpact: ScoreBreakdown;
  };
}
