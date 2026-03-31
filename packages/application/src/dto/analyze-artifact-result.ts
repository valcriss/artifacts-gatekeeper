import type { ArtifactAnalysisSummaryDto } from "./artifact-list-item.js";
import type { ResolveDecisionDto } from "./resolve-artifact.js";

export interface AnalyzeArtifactResultDto {
  artifactId: string | null;
  ecosystem: string;
  decision: ResolveDecisionDto | null;
  analysisSummary: ArtifactAnalysisSummaryDto;
}
