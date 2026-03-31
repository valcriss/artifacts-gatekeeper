import type {
  ArtifactIdentifierDto,
  ArtifactAnalysisSummaryDto,
  ArtifactMetadataSummaryDto
} from "./artifact-list-item.js";
import type { ArtifactDecision } from "@gatekeeper/domain";

export interface ArtifactLatestStateDto {
  id: string;
  catalogKey: string;
  type: string;
  createdAt: string | null;
  updatedAt: string | null;
  latestDecisionAt?: string | null;
  identifier: ArtifactIdentifierDto;
  displayName: string;
  requestedVersionOrTag: string;
  resolvedVersionOrDigest: string | null;
  metadataSummary: ArtifactMetadataSummaryDto;
  analysisSummary: ArtifactAnalysisSummaryDto;
  decision: ArtifactDecision | null;
}
