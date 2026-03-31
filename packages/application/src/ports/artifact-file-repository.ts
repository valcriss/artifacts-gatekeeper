import type { ArtifactFile } from "@gatekeeper/domain";

export interface ArtifactFileRepository {
  listByArtifactId(artifactId: string): Promise<ArtifactFile[]>;
  replaceForArtifact(artifactId: string, files: ArtifactFile[]): Promise<ArtifactFile[]>;
}
