import type { Artifact, ArtifactDecision } from "@gatekeeper/domain";
import type { ArtifactListItemDto } from "../dto/artifact-list-item.js";
import {
  toArtifactAnalysisSummary,
  toArtifactDisplayName,
  toArtifactMetadataSummary,
  toArtifactTimestamps,
  toRequestedVersionOrTag,
  toResolvedVersionOrDigest
} from "./artifact-summary-mapper.js";

export const toArtifactListItemDto = (
  artifact: Artifact,
  decision: ArtifactDecision | null
): ArtifactListItemDto => {
  const timestamps = toArtifactTimestamps(artifact);
  return {
    id: artifact.id,
    catalogKey: artifact.catalogKey,
    displayName: toArtifactDisplayName(artifact),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
    latestDecisionAt: timestamps.latestDecisionAt,
    requestedVersionOrTag: toRequestedVersionOrTag(artifact),
    resolvedVersionOrDigest: toResolvedVersionOrDigest(artifact),
    identifier: artifact.identifier,
    metadataSummary: toArtifactMetadataSummary(artifact),
    analysisSummary: toArtifactAnalysisSummary(artifact, decision),
    decision
  };
};
