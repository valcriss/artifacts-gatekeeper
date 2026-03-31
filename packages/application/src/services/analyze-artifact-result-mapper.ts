import type { Artifact } from "@gatekeeper/domain";
import type { ArtifactAnalysisSummaryDto } from "../dto/artifact-list-item.js";
import type { AnalyzeArtifactResultDto } from "../dto/analyze-artifact-result.js";
import type { ResolveDecisionDto } from "../dto/resolve-artifact.js";
import type { AnalysisSummary } from "../ports/analysis-port.js";
import { toArtifactAnalysisSummary } from "./artifact-summary-mapper.js";
import { toResolveDecisionDto } from "./resolve-artifact-mapper.js";

export const toAnalyzeArtifactResultDto = (input: {
  artifact: Artifact | null;
  ecosystem: string;
  decision: ResolveDecisionDto | null;
  analysisSummary: ArtifactAnalysisSummaryDto;
}): AnalyzeArtifactResultDto => ({
  artifactId: input.artifact?.id ?? null,
  ecosystem: input.ecosystem,
  decision: input.decision,
  analysisSummary: input.analysisSummary
});

export const toAnalyzeArtifactSummary = (
  artifact: Artifact,
  summary: AnalysisSummary | null,
  decision: Parameters<typeof toArtifactAnalysisSummary>[1]
) => toArtifactAnalysisSummary(withAnalysisSummary(artifact, summary), decision);

export const mapAnalyzeDecision = toResolveDecisionDto;

const withAnalysisSummary = (artifact: Artifact, summary: AnalysisSummary | null): Artifact => ({
  ...artifact,
  metadata: {
    ...artifact.metadata,
    latestAnalysisSummary: summary
  }
});
