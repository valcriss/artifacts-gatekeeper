import type { ApprovalRequestViewDto } from "../dto/approval-request-view.js";
import type { ApprovalRequestRepository } from "../ports/approval-request-repository.js";
import type { ArtifactLatestStateDto } from "../dto/artifact-latest-state.js";
import { toArtifactStateReferenceDto } from "./artifact-state-reference-mapper.js";
import type { Artifact } from "@gatekeeper/domain";
import {
  toArtifactDisplayName,
  toRequestedVersionOrTag,
  toResolvedVersionOrDigest
} from "./artifact-summary-mapper.js";

type RequestListItem = Awaited<ReturnType<ApprovalRequestRepository["list"]>>[number];
type ArtifactLike = ArtifactLatestStateDto | Artifact | null | undefined;

export const toApprovalRequestViewDto = (
  request: RequestListItem,
  artifact?: ArtifactLike
): ApprovalRequestViewDto => ({
  ...request,
  artifact: artifactReferenceView(request.artifactId, artifact)
});

const artifactDisplayName = (artifact: Artifact | null | undefined) =>
  artifact ? toArtifactDisplayName(artifact) : null;

const artifactReference = (artifact: Artifact | null | undefined) =>
  artifact ? toResolvedVersionOrDigest(artifact) ?? toRequestedVersionOrTag(artifact) : null;

const artifactReferenceView = (
  artifactId: string,
  artifact: ArtifactLike
) => {
  if (isLatestState(artifact)) return toArtifactStateReferenceDto(artifact);
  if (!artifact) return null;
  return {
    id: artifact.id,
    catalogKey: artifact.catalogKey,
    type: artifact.identifier.type,
    displayName: artifactDisplayName(artifact) ?? artifactId,
    requestedVersionOrTag: toRequestedVersionOrTag(artifact),
    resolvedVersionOrDigest: artifactReference(artifact),
    effectiveStatus: "unknown",
    scanStatus: "pending"
  } as const;
};

const isLatestState = (artifact: ArtifactLike): artifact is ArtifactLatestStateDto =>
  Boolean(artifact && "displayName" in artifact && "requestedVersionOrTag" in artifact);
