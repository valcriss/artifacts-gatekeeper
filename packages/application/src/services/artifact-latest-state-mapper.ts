import type { ArtifactLatestStateDto } from "../dto/artifact-latest-state.js";
import type { ArtifactWithLatestDecision } from "../ports/artifact-repository.js";
import {
  toArtifactAnalysisSummary,
  toArtifactDisplayName,
  toArtifactMetadataSummary,
  toArtifactTimestamps,
  toRequestedVersionOrTag,
  toResolvedVersionOrDigest
} from "./artifact-summary-mapper.js";

export const toArtifactLatestStateDto = (
  item: ArtifactWithLatestDecision
): ArtifactLatestStateDto => {
  const timestamps = toArtifactTimestamps(item.artifact);
  return {
    id: item.artifact.id,
    catalogKey: item.artifact.catalogKey,
    type: item.artifact.identifier.type,
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
    latestDecisionAt: timestamps.latestDecisionAt,
    identifier: item.artifact.identifier,
    displayName: toArtifactDisplayName(item.artifact),
    requestedVersionOrTag: toRequestedVersionOrTag(item.artifact),
    resolvedVersionOrDigest: toResolvedVersionOrDigest(item.artifact),
    metadataSummary: toArtifactMetadataSummary(item.artifact),
    analysisSummary: toArtifactAnalysisSummary(item.artifact, item.decision),
    decision: item.decision
  };
};

export const indexArtifactLatestStates = (items: ArtifactLatestStateDto[]) =>
  Object.fromEntries(items.map((item) => [item.id, item] as const));
