export interface RefreshArtifactMetadataResultDto {
  artifactId: string;
  ecosystem: string;
  refreshed: true;
  requestedReference: string | null;
  resolvedReference: string | null;
  analysisEnqueued: boolean;
}
