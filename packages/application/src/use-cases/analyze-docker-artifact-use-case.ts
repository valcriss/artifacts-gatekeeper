import { buildDecision, type ArtifactDecision, type ArtifactIdentifier, type RiskReason } from "@gatekeeper/domain";
import type { AnalysisResultEntry, AnalysisResultRepository } from "../ports/analysis-result-repository.js";
import type { DecisionCachePort, MetadataCachePort, ResolutionCachePort } from "../ports/cache-ports.js";
import type { AnalysisSummary, DockerArtifactAnalysisPort } from "../ports/analysis-port.js";
import type { ArtifactRepository, DecisionRepository } from "../ports/artifact-repository.js";
import type { ScoringConfigRepository } from "../ports/scoring-config-repository.js";
import { CACHE_TTLS, cacheKeys } from "../services/cache-policy.js";

interface AnalyzeDockerInput {
  artifactId?: string;
  repository: string;
  tag: string;
  digest: string;
  mediaType?: string;
  manifestKind?: AnalysisSummary["manifestKind"];
  manifestCount?: number;
  platformCount?: number;
  mode: "observation" | "warn" | "enforce";
}

interface AnalyzeDockerResult {
  artifactId: string;
  decision: ArtifactDecision;
  summary: AnalysisSummary;
}

export class AnalyzeDockerArtifactUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly decisions: DecisionRepository,
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly analyses: AnalysisResultRepository,
    private readonly analyzer: DockerArtifactAnalysisPort,
    private readonly caches?: {
      metadata: MetadataCachePort;
      decision: DecisionCachePort;
      resolution: ResolutionCachePort;
    }
  ) {}

  async execute(input: AnalyzeDockerInput): Promise<AnalyzeDockerResult> {
    const artifact = await this.loadArtifact(input);
    const history = await this.analyses.listByArtifactId(artifact.id);
    const summary = withScanHistory(hydrateSummary(await this.analyzer.analyze(input), input), history);
    const policy = await this.scoringConfigs.getActive();
    const decision = await this.saveDecision(artifact.id, input, summary, policy.policy);
    await this.persistArtifact(artifact, input, summary);
    await this.persistAnalysis(artifact.id, summary, decision.reasons);
    await this.cacheDecision(input, decision);
    this.logAnalysis(input, summary, decision.status);
    return { artifactId: artifact.id, decision, summary };
  }

  private async loadArtifact(input: AnalyzeDockerInput) {
    const existing = input.artifactId ? await this.artifacts.findById(input.artifactId) : null;
    if (existing) return existing;
    return this.artifacts.save({
      catalogKey: `docker:${input.repository}:${input.digest}`,
      identifier: toIdentifier(input.repository, input.tag, input.digest),
      metadata: { ecosystem: "docker" }
    });
  }

  private saveDecision(
    artifactId: string,
    input: AnalyzeDockerInput,
    summary: AnalysisSummary,
    policy: Awaited<ReturnType<ScoringConfigRepository["getActive"]>>["policy"]
  ) {
    const decision = buildDecision(artifactId, buildBreakdown(input, summary), buildReasons(input, summary), policy, input.mode);
    return this.decisions.save({ ...decision, source: "analysis" as const });
  }

  private persistArtifact(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    input: AnalyzeDockerInput,
    summary: AnalysisSummary
  ) {
    return this.artifacts.save({
      id: artifact.id,
      catalogKey: artifact.catalogKey,
      identifier: toIdentifier(input.repository, input.tag, input.digest),
      metadata: {
        ...artifact.metadata,
        latestAnalysisSummary: summary,
        docker: buildDockerSummary(input, summary)
      }
    });
  }

  private persistAnalysis(artifactId: string, summary: AnalysisSummary, reasons: RiskReason[]) {
    return this.analyses.create({
      artifactId,
      scanner: "docker-policy",
      status: summary.status === "completed" ? "completed" : "fallback",
      errorMessage: summary.unavailableReason,
      summary: { analysis: summary, reasons }
    });
  }

  private cacheDecision(input: AnalyzeDockerInput, decision: ArtifactDecision) {
    const key = cacheKeys.decision("docker", input.repository, input.digest);
    return this.caches?.decision.set(key, decision as unknown as Record<string, unknown>, CACHE_TTLS.decision);
  }

  private logAnalysis(input: AnalyzeDockerInput, summary: AnalysisSummary, status: string) {
    console.info(JSON.stringify({
      scope: "analysis",
      event: summary.status === "completed" ? "analysis.end" : "analysis.error",
      ecosystem: "docker",
      repository: input.repository,
      tag: input.tag,
      digest: input.digest,
      scanStatus: summary.status,
      status
    }));
  }
}

const buildBreakdown = (input: AnalyzeDockerInput, summary: AnalysisSummary) => ({
  vulnerabilities: vulnerabilityScore(summary),
  supplyChain: supplyChainScore(input, summary),
  provenance: provenanceScore(summary),
  freshness: freshnessScore(summary),
  maintenance: maintenanceScore(summary),
  reputation: 10,
  hygiene: hygieneScore(summary)
});

const vulnerabilityScore = (summary: AnalysisSummary) => clamp(
  summary.vulnerabilities.critical * 45 +
  summary.vulnerabilities.high * 18 +
  summary.vulnerabilities.medium * 8 +
  summary.vulnerabilities.low * 3
);

const supplyChainScore = (input: AnalyzeDockerInput, summary: AnalysisSummary) =>
  clamp((input.tag === "latest" ? 35 : 15) + manifestPenalty(summary, 12));

const provenanceScore = (summary: AnalysisSummary) => {
  if (summary.quarantined) return 100;
  if (isForbiddenMediaType(summary.mediaType)) return 80;
  if (summary.manifestKind === "unknown") return 45;
  return clamp(10 + manifestPenalty(summary, 15));
};

const freshnessScore = (summary: AnalysisSummary) => {
  if (!summary.scanHistory?.lastSuccessfulScanAt) return 25;
  return scanAgeDays(summary.scanHistory.lastSuccessfulScanAt) > 30 ? 30 : 5;
};

const maintenanceScore = (summary: AnalysisSummary) => {
  if (!summary.scanHistory?.successfulScans) return 20;
  return summary.scanHistory.successfulScans > 3 ? 5 : 12;
};

const hygieneScore = (summary: AnalysisSummary) => {
  if (summary.status === "unavailable") return missingScanPenalty(summary);
  if (summary.manifestKind === "unknown") return 40;
  if (hasEmptyIndex(summary)) return 55;
  return clamp(10 + manifestPenalty(summary, 10));
};

const missingScanPenalty = (summary: AnalysisSummary) => (
  summary.scanHistory?.successfulScans ? 24 : 45
);

const manifestPenalty = (summary: AnalysisSummary, weight: number) => (
  summary.manifestKind === "index" ? weight + indexDepthPenalty(summary) : 0
);

const indexDepthPenalty = (summary: AnalysisSummary) => {
  if (hasEmptyIndex(summary)) return 25;
  if ((summary.platformCount ?? 0) > 4) return 10;
  return 5;
};

const buildReasons = (input: AnalyzeDockerInput, summary: AnalysisSummary) => [
  ...blockingReasons(summary),
  ...informationalReasons(input, summary)
];

const blockingReasons = (summary: AnalysisSummary) => {
  if (summary.quarantined) return [reason("quarantined-digest", "Docker digest is quarantined by upstream policy", true)];
  if (isForbiddenMediaType(summary.mediaType)) return [reason("unsupported-media-type", "Docker media type is not allowed by policy", true)];
  if (hasEmptyIndex(summary)) return [reason("empty-manifest-index", "OCI image index does not expose any usable platform manifest", true)];
  if (summary.vulnerabilities.critical > 0) return [reason("critical-vulnerability", `Docker image has ${summary.vulnerabilities.critical} critical vulnerabilities`, true)];
  return [];
};

const informationalReasons = (input: AnalyzeDockerInput, summary: AnalysisSummary) => {
  const reasons: RiskReason[] = [];
  if (input.tag === "latest") reasons.push(reason("mutable-tag-request", "Mutable Docker tag requested", false));
  if (summary.manifestKind === "index") reasons.push(reason("oci-image-index", `OCI image index resolves ${summary.platformCount ?? 0} platform variants`, false));
  if (summary.status === "unavailable") reasons.push(reason("scan-unavailable", summary.unavailableReason ?? "Docker scan unavailable", false));
  if (!summary.scanHistory?.successfulScans) reasons.push(reason("digest-scan-history-missing", "No previous successful digest scan is available", false));
  if (!reasons.length) reasons.push(reason("docker-scan-complete", "Docker digest analyzed successfully", false));
  return reasons;
};

const hydrateSummary = (summary: AnalysisSummary, input: AnalyzeDockerInput): AnalysisSummary => ({
  ...summary,
  mediaType: summary.mediaType ?? input.mediaType,
  manifestKind: summary.manifestKind ?? input.manifestKind ?? manifestKind(summary.mediaType ?? input.mediaType),
  manifestCount: summary.manifestCount ?? input.manifestCount ?? fallbackManifestCount(summary, input),
  platformCount: summary.platformCount ?? input.platformCount ?? fallbackPlatformCount(summary, input)
});

const withScanHistory = (summary: AnalysisSummary, history: AnalysisResultEntry[]): AnalysisSummary => ({
  ...summary,
  scanHistory: summarizeHistory(history)
});

const summarizeHistory = (history: AnalysisResultEntry[]) => {
  const lastScanAt = history[0]?.createdAt;
  const completed = history.filter((entry) => entry.status === "completed");
  return {
    totalScans: history.length,
    successfulScans: completed.length,
    lastScanAt,
    lastSuccessfulScanAt: completed[0]?.createdAt
  };
};

const buildDockerSummary = (input: AnalyzeDockerInput, summary: AnalysisSummary) => ({
  requestedTag: input.tag,
  resolvedDigest: input.digest,
  mediaType: summary.mediaType ?? input.mediaType ?? null,
  manifestKind: summary.manifestKind ?? input.manifestKind ?? "unknown",
  manifestCount: summary.manifestCount ?? input.manifestCount ?? null,
  platformCount: summary.platformCount ?? input.platformCount ?? null,
  lastResolvedAt: new Date().toISOString(),
  lastSuccessfulScanAt: summary.scanHistory?.lastSuccessfulScanAt ?? null
});

const toIdentifier = (repository: string, tag: string, digest: string): ArtifactIdentifier => ({
  type: "docker",
  name: repository,
  tag,
  digest
});

const hasEmptyIndex = (summary: AnalysisSummary) => (
  summary.manifestKind === "index" &&
  ((summary.manifestCount ?? 0) === 0 || (summary.platformCount ?? 0) === 0)
);

const manifestKind = (mediaType?: string): AnalysisSummary["manifestKind"] => {
  if (!mediaType) return "unknown";
  if (mediaType.includes("manifest.list") || mediaType.includes(".image.index.")) return "index";
  if (mediaType.includes("manifest")) return "manifest";
  return "unknown";
};

const fallbackManifestCount = (summary: AnalysisSummary, input: AnalyzeDockerInput) => {
  if (manifestKind(summary.mediaType ?? input.mediaType) === "manifest") return 1;
  return 0;
};

const fallbackPlatformCount = (summary: AnalysisSummary, input: AnalyzeDockerInput) => {
  if (manifestKind(summary.mediaType ?? input.mediaType) === "manifest") return 1;
  return 0;
};

const isForbiddenMediaType = (mediaType?: string) => {
  if (!mediaType) return false;
  return !allowedMediaTypes.includes(mediaType);
};

const scanAgeDays = (isoDate: string) => (
  (Date.now() - new Date(isoDate).getTime()) / (1000 * 60 * 60 * 24)
);

const allowedMediaTypes: string[] = [
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json"
];

const reason = (code: string, message: string, blocking: boolean): RiskReason => ({ code, message, blocking });
const clamp = (value: number) => Math.max(0, Math.min(value, 100));
