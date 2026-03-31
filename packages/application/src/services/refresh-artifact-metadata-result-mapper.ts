import type { RefreshArtifactMetadataResultDto } from "../dto/refresh-artifact-metadata-result.js";

export const toRefreshArtifactMetadataResultDto = (input: {
  artifactId: string;
  ecosystem: string;
  requestedReference: string | null;
  resolvedReference: string | null;
  analysisEnqueued: boolean;
}): RefreshArtifactMetadataResultDto => ({
  artifactId: input.artifactId,
  ecosystem: input.ecosystem,
  refreshed: true,
  requestedReference: input.requestedReference,
  resolvedReference: input.resolvedReference,
  analysisEnqueued: input.analysisEnqueued
});
