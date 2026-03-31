import type { Artifact, ArtifactDecision } from "@gatekeeper/domain";
import type {
  ArtifactAnalysisSummaryDto,
  ArtifactMetadataSummaryDto
} from "../dto/artifact-list-item.js";
import type { AnalysisSummary } from "../ports/analysis-port.js";

export const toArtifactDisplayName = (artifact: Artifact) => {
  if (artifact.identifier.type === "docker") return `${artifact.identifier.name}:${toRequestedVersionOrTag(artifact)}`;
  if (artifact.identifier.type === "python") return `${artifact.identifier.name} ${artifact.identifier.version ?? "latest"} / ${readPythonSummary(artifact)?.selectedKind ?? "unresolved"}`;
  return `${artifact.identifier.name}@${artifact.identifier.version ?? "latest"}`;
};

export const toArtifactTimestamps = (artifact: Artifact) => ({
  createdAt: readStringMetadata(artifact, "createdAt"),
  updatedAt: readStringMetadata(artifact, "updatedAt"),
  latestDecisionAt: readStringMetadata(artifact, "latestDecisionAt")
});

export const toRequestedVersionOrTag = (artifact: Artifact) =>
  artifact.identifier.type === "docker"
    ? readDockerSummary(artifact)?.requestedTag ?? artifact.identifier.tag ?? "latest"
    : artifact.identifier.version ?? "latest";

export const toResolvedVersionOrDigest = (artifact: Artifact) => {
  if (artifact.identifier.type === "docker") return artifact.identifier.digest ?? readAnalysisSummary(artifact)?.resolvedDigest ?? null;
  if (artifact.identifier.type === "python") return readPythonSummary(artifact)?.selectedFile ?? artifact.identifier.version ?? null;
  return readAnalysisSummary(artifact)?.resolvedVersion ?? artifact.identifier.version ?? null;
};

export const toArtifactMetadataSummary = (
  artifact: Artifact
): ArtifactMetadataSummaryDto => ({
  ecosystem: artifact.identifier.type,
  version: artifact.identifier.version ?? artifact.identifier.tag ?? "latest",
  immutableDigest: artifact.identifier.digest ?? null,
  selectedFile: readPythonSummary(artifact)?.selectedFile ?? null,
  selectedKind: readPythonSummary(artifact)?.selectedKind ?? null,
  runtime: readPythonSummary(artifact)?.runtime ?? null,
  platform: readPythonSummary(artifact)?.platform ?? null,
  yankedFiles: readPythonSummary(artifact)?.yankedFiles ?? 0,
  requestedTag: readDockerSummary(artifact)?.requestedTag ?? null,
  mediaType: readDockerSummary(artifact)?.mediaType ?? null,
  manifestKind: readDockerSummary(artifact)?.manifestKind ?? null,
  manifestCount: readDockerSummary(artifact)?.manifestCount ?? null,
  platformCount: readDockerSummary(artifact)?.platformCount ?? null,
  lastResolvedAt: readDockerSummary(artifact)?.lastResolvedAt ?? null,
  lastSuccessfulScanAt: readDockerSummary(artifact)?.lastSuccessfulScanAt ?? null
});

export const toArtifactAnalysisSummary = (
  artifact: Artifact,
  decision: ArtifactDecision | null
): ArtifactAnalysisSummaryDto => {
  const analysis = readAnalysisSummary(artifact);
  return {
    ...toBaseAnalysisSummary(analysis),
    source: decision?.source ?? "analysis-pending",
    effectiveStatus: decision?.effectiveStatus ?? "approved",
    topReasons: decision?.reasons?.slice(0, 3) ?? [],
    whyBlocked: toBlockingReasons(decision)
  };
};

const toBlockingReasons = (decision: ArtifactDecision | null) =>
  decision?.status === "blocked" ? decision.reasons?.filter((reason) => reason.blocking) ?? [] : [];

const toBaseAnalysisSummary = (
  analysis: AnalysisSummary | null
): Omit<ArtifactAnalysisSummaryDto, "source" | "effectiveStatus" | "topReasons" | "whyBlocked"> => ({
  scanStatus: analysis?.status ?? "pending",
  scanner: analysis?.scanner ?? null,
  resolvedVersion: analysis?.resolvedVersion ?? null,
  resolvedDigest: analysis?.resolvedDigest ?? null,
  mediaType: analysis?.mediaType ?? null,
  manifestKind: analysis?.manifestKind ?? null,
  manifestCount: analysis?.manifestCount ?? null,
  platformCount: analysis?.platformCount ?? null,
  vulnerabilities: analysis?.vulnerabilities ?? null,
  unavailableReason: analysis?.unavailableReason ?? null,
  quarantined: analysis?.quarantined ?? false,
  scanHistory: analysis?.scanHistory ?? null
});

const readAnalysisSummary = (artifact: Artifact) =>
  (artifact.metadata.latestAnalysisSummary ?? null) as AnalysisSummary | null;

const readPythonSummary = (artifact: Artifact) =>
  (artifact.metadata.python ?? null) as {
    selectedFile?: string | null;
    selectedKind?: string | null;
    runtime?: string | null;
    platform?: string | null;
    yankedFiles?: number;
  } | null;

const readDockerSummary = (artifact: Artifact) =>
  (artifact.metadata.docker ?? null) as {
    requestedTag?: string | null;
    mediaType?: string | null;
    manifestKind?: string | null;
    manifestCount?: number | null;
    platformCount?: number | null;
    lastResolvedAt?: string | null;
    lastSuccessfulScanAt?: string | null;
  } | null;

const readStringMetadata = (artifact: Artifact, key: string) => {
  const value = artifact.metadata[key];
  return typeof value === "string" ? value : null;
};
