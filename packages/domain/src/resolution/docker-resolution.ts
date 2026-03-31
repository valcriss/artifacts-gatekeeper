import type { ResolvedArtifact } from "../artifact/types.js";

export const resolveDockerArtifact = (
  repository: string,
  tag: string,
  digest: string
): ResolvedArtifact => ({
  packageName: repository,
  requestedRange: tag,
  resolvedVersion: tag,
  strategy: "digest",
  explanation: `Resolved ${tag} to immutable digest`,
  digest
});

