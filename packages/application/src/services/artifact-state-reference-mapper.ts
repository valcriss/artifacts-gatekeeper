import type { ArtifactStateReferenceDto } from "../dto/artifact-state-reference.js";
import type { ArtifactLatestStateDto } from "../dto/artifact-latest-state.js";

export const toArtifactStateReferenceDto = (
  artifact: ArtifactLatestStateDto | null | undefined
): ArtifactStateReferenceDto | null =>
  artifact
    ? {
        id: artifact.id,
        catalogKey: artifact.catalogKey,
        type: artifact.type,
        displayName: artifact.displayName,
        requestedVersionOrTag: artifact.requestedVersionOrTag,
        resolvedVersionOrDigest: artifact.resolvedVersionOrDigest,
        effectiveStatus: artifact.decision?.effectiveStatus ?? "unknown",
        scanStatus: artifact.analysisSummary.scanStatus
      }
    : null;
