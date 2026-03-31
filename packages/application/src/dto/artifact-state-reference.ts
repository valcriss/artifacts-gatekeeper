import type { ArtifactLatestStateDto } from "./artifact-latest-state.js";

export interface ArtifactStateReferenceDto {
  id: ArtifactLatestStateDto["id"];
  catalogKey: ArtifactLatestStateDto["catalogKey"];
  type: ArtifactLatestStateDto["type"];
  displayName: ArtifactLatestStateDto["displayName"];
  requestedVersionOrTag: ArtifactLatestStateDto["requestedVersionOrTag"];
  resolvedVersionOrDigest: ArtifactLatestStateDto["resolvedVersionOrDigest"];
  effectiveStatus: ArtifactLatestStateDto["decision"] extends { effectiveStatus: infer T }
    ? T | "unknown"
    : string;
  scanStatus: ArtifactLatestStateDto["analysisSummary"]["scanStatus"];
}
