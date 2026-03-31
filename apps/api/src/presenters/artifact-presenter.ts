import type { Artifact, ArtifactDecision } from "@gatekeeper/domain";
import { toArtifactListItemDto } from "@gatekeeper/application";

export const presentArtifact = (
  artifact: Artifact,
  decision: ArtifactDecision | null
) => toArtifactListItemDto(artifact, decision);
