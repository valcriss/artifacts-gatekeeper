import type { ArtifactDecision, ResolvedArtifact } from "@gatekeeper/domain";
import type {
  DockerResolveResponseDto,
  DockerResolutionDto,
  NpmResolveResponseDto,
  NpmResolutionDto,
  PythonResolvedFileDto,
  PythonResolveResponseDto,
  PythonResolutionDto,
  ResolveDecisionDto
} from "../dto/resolve-artifact.js";

export const toResolveDecisionDto = (
  decision: ArtifactDecision | null | undefined
): ResolveDecisionDto | null => {
  if (!decision) return null;
  return {
    status: decision.status,
    effectiveStatus: decision.effectiveStatus,
    mode: decision.mode,
    score: decision.score,
    source: decision.source,
    breakdown: decision.breakdown,
    reasons: decision.reasons
  };
};

export const toNpmResolveResponseDto = (input: {
  requestedRange?: string;
  resolution: ResolvedArtifact | null;
  decision: ArtifactDecision | null;
}): NpmResolveResponseDto => ({
  ecosystem: "npm",
  artifactId: input.decision?.artifactId ?? null,
  requestedRange: input.requestedRange ?? null,
  resolution: toNpmResolutionDto(input.resolution),
  decision: toResolveDecisionDto(input.decision)
});

export const toPythonResolveResponseDto = (input: {
  artifactId: string;
  requestedVersion: string;
  resolution: ResolvedArtifact | null;
  decision: ArtifactDecision;
}): PythonResolveResponseDto => ({
  ecosystem: "python",
  artifactId: input.artifactId,
  requestedVersion: input.requestedVersion,
  resolution: toPythonResolutionDto(input.resolution),
  decision: toResolveDecisionDto(input.decision)!
});

export const toDockerResolveResponseDto = (input: {
  artifactId: string;
  requestedTag: string;
  resolution: ResolvedArtifact | null;
  decision: ArtifactDecision;
}): DockerResolveResponseDto => ({
  ecosystem: "docker",
  artifactId: input.artifactId,
  requestedTag: input.requestedTag,
  resolution: toDockerResolutionDto(input.requestedTag, input.resolution),
  decision: toResolveDecisionDto(input.decision)!
});

const toNpmResolutionDto = (
  resolution: ResolvedArtifact | null
): NpmResolutionDto | null => {
  if (!resolution || !("packageName" in resolution)) return null;
  return {
    packageName: resolution.packageName,
    resolvedVersion: resolution.resolvedVersion,
    strategy: resolution.strategy
  };
};

const toPythonResolutionDto = (
  resolution: ResolvedArtifact | null
): PythonResolutionDto | null => {
  if (!resolution || !("packageName" in resolution)) return null;
  const pythonResolution = resolution as ResolvedArtifact & { file?: PythonResolvedFileDto | null };
  return {
    packageName: pythonResolution.packageName,
    resolvedVersion: pythonResolution.resolvedVersion,
    strategy: pythonResolution.strategy,
    file: toPythonResolvedFileDto(pythonResolution.file)
  };
};

const toPythonResolvedFileDto = (
  file: PythonResolvedFileDto | null | undefined
): PythonResolvedFileDto | null => {
  if (!file) return null;
  return {
    name: file.name,
    kind: file.kind,
    version: file.version,
    platform: file.platform,
    requiresPython: file.requiresPython,
    yanked: file.yanked
  };
};

const toDockerResolutionDto = (
  requestedTag: string,
  resolution: ResolvedArtifact | null
): DockerResolutionDto | null => {
  const dockerResolution = asDockerResolution(resolution);
  if (!dockerResolution) return null;
  return mapDockerResolution(requestedTag, dockerResolution);
};

const asDockerResolution = (resolution: ResolvedArtifact | null) => {
  if (!resolution || !("packageName" in resolution) || !resolution.digest) return null;
  return resolution as ResolvedArtifact & {
    packageName: string;
    digest: string;
    strategy: string;
    requestedRange?: string;
  };
};

const mapDockerResolution = (
  requestedTag: string,
  resolution: {
    packageName: string;
    digest: string;
    strategy: string;
    requestedRange?: string;
  }
): DockerResolutionDto => ({
  repository: resolution.packageName,
  tag: resolution.requestedRange ?? requestedTag,
  digest: resolution.digest,
  strategy: resolution.strategy
});
