import { buildDecision, resolveDockerArtifact, type ArtifactDecision, type ArtifactIdentifier, type RiskReason } from "@gatekeeper/domain";
import type { AnalysisResultRepository } from "../ports/analysis-result-repository.js";
import type { DecisionCachePort, MetadataCachePort, ResolutionCachePort } from "../ports/cache-ports.js";
import type { AnalysisSummary } from "../ports/analysis-port.js";
import type { ArtifactRepository, DecisionRepository } from "../ports/artifact-repository.js";
import type { JobSchedulerPort } from "../ports/job-scheduler-port.js";
import type { DockerImageMetadata, DockerRegistryPort } from "../ports/registry-ports.js";
import type { ScoringConfigRepository } from "../ports/scoring-config-repository.js";
import { CACHE_TTLS, cacheKeys } from "../services/cache-policy.js";
import type { DockerResolveResponseDto } from "../dto/resolve-artifact.js";
import { toDockerResolveResponseDto } from "../services/resolve-artifact-mapper.js";

interface ResolveDockerInput {
  repository: string;
  tag: string;
  mode: "observation" | "warn" | "enforce";
}

export class ResolveDockerArtifactUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly decisions: DecisionRepository,
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly analyses: AnalysisResultRepository,
    private readonly dockerRegistry: DockerRegistryPort,
    private readonly caches?: {
      metadata: MetadataCachePort;
      decision: DecisionCachePort;
      resolution: ResolutionCachePort;
    },
    private readonly scheduler?: JobSchedulerPort
  ) {}

  async execute(input: ResolveDockerInput): Promise<DockerResolveResponseDto> {
    const metadata = await this.resolveMetadata(input);
    if (!metadata) return this.handleMissingDigest(input);
    const artifact = await this.saveResolvedArtifact(input, metadata);
    const cached = await this.readCachedDecision(artifact.id, input.repository, metadata.digest);
    if (cached) return resolvedResult(artifact.id, metadata, cached);
    const existing = await this.readPersistedDecision(artifact.id, input.repository, metadata.digest);
    if (existing) return resolvedResult(artifact.id, metadata, existing);
    if (isImmediatelyBlocked(metadata)) return this.handleBlockedResolution(artifact.id, input, metadata);
    return this.handlePendingAnalysis(artifact.id, input, metadata);
  }

  private async resolveMetadata(input: ResolveDockerInput) {
    const cached = await this.readCachedMetadata(input);
    if (cached?.digest) return cached;
    try {
      const metadata = await this.dockerRegistry.resolveTag(input.repository, input.tag);
      await this.cacheResolution(input, metadata);
      return metadata;
    } catch {
      return null;
    }
  }

  private readCachedMetadata(input: ResolveDockerInput) {
    const key = cacheKeys.metadata("docker", `${input.repository}:${input.tag}`);
    if (!this.caches) return Promise.resolve(null);
    return this.caches.metadata.get(key).then((value) => value as unknown as DockerImageMetadata | null);
  }

  private async cacheResolution(input: ResolveDockerInput, metadata: DockerImageMetadata) {
    if (!this.caches) return;
    await this.caches.metadata.set(cacheKeys.metadata("docker", `${input.repository}:${input.tag}`), metadata as unknown as Record<string, unknown>, CACHE_TTLS.metadata);
    await this.caches.resolution.set(cacheKeys.resolution("docker", input.repository, input.tag), toResolution(metadata) as unknown as Record<string, unknown>, CACHE_TTLS.resolution);
  }

  private async readCachedDecision(artifactId: string, repository: string, digest: string) {
    const cached = await this.caches?.decision.get(cacheKeys.decision("docker", repository, digest));
    if (!cached) return null;
    return { ...(cached as unknown as ArtifactDecision), artifactId, source: "cache" as const };
  }

  private async readPersistedDecision(artifactId: string, repository: string, digest: string) {
    const decision = await this.decisions.findLatestByArtifactId(artifactId);
    if (!decision) return null;
    await this.caches?.decision.set(cacheKeys.decision("docker", repository, digest), decision as unknown as Record<string, unknown>, CACHE_TTLS.decision);
    return decision;
  }

  private async saveResolvedArtifact(input: ResolveDockerInput, metadata: DockerImageMetadata) {
    const catalogKey = `docker:${input.repository}:${metadata.digest}`;
    const existing = await this.artifacts.findByCatalogKey(catalogKey);
    return this.artifacts.save({
      id: existing?.id,
      catalogKey,
      identifier: toIdentifier(input.repository, input.tag, metadata.digest),
      metadata: buildResolvedMetadata(input.tag, metadata, existing?.metadata ?? {})
    });
  }

  private async handlePendingAnalysis(artifactId: string, input: ResolveDockerInput, metadata: DockerImageMetadata) {
    const policy = await this.scoringConfigs.getActive();
    const decision = await this.decisions.save(buildPendingDecision(artifactId, input, metadata, policy.policy));
    await this.recordPendingAnalysis(artifactId, input, metadata, decision.reasons);
    await this.cachePendingDecision(input.repository, metadata.digest, decision);
    await this.enqueueDockerScan(input, metadata, artifactId);
    return resolvedResult(artifactId, metadata, decision);
  }

  private async handleBlockedResolution(artifactId: string, input: ResolveDockerInput, metadata: DockerImageMetadata) {
    const policy = await this.scoringConfigs.getActive();
    const decision = await this.decisions.save(buildBlockedResolutionDecision(artifactId, input, metadata, policy.policy));
    await this.recordRejectedAnalysis(artifactId, metadata, decision.reasons);
    await this.cachePendingDecision(input.repository, metadata.digest, decision);
    this.logResolution("docker.resolution.blocked", input, metadata.digest, decision.status);
    return resolvedResult(artifactId, metadata, decision);
  }

  private async handleMissingDigest(input: ResolveDockerInput) {
    const artifact = await this.createMissingDigestArtifact(input);
    const policy = await this.scoringConfigs.getActive();
    const decision = await this.decisions.save(buildMissingDigestDecision(artifact.id, input, policy.policy));
    await this.recordMissingDigestAnalysis(artifact.id, input);
    this.logResolution("docker.resolution.blocked", input, null, decision.status);
    return createMissingDigestResponse(artifact.id, input.tag, decision);
  }

  private createMissingDigestArtifact(input: ResolveDockerInput) {
    return this.artifacts.save({
      catalogKey: `docker:${input.repository}:${input.tag}`,
      identifier: { type: "docker", name: input.repository, tag: input.tag },
      metadata: { ecosystem: "docker", docker: buildMissingDockerSummary(input) }
    });
  }

  private recordMissingDigestAnalysis(artifactId: string, input: ResolveDockerInput) {
    return this.analyses.create({
      artifactId,
      scanner: "docker-policy",
      status: "failed",
      errorMessage: "Digest unavailable",
      summary: { analysis: missingDigestSummary(input) }
    });
  }

  private recordPendingAnalysis(
    artifactId: string,
    input: ResolveDockerInput,
    metadata: DockerImageMetadata,
    reasons: RiskReason[]
  ) {
    return this.analyses.create({
      artifactId,
      scanner: "docker-policy",
      status: "fallback",
      summary: { analysis: pendingSummary(input, metadata), reasons }
    });
  }

  private recordRejectedAnalysis(artifactId: string, metadata: DockerImageMetadata, reasons: RiskReason[]) {
    return this.analyses.create({
      artifactId,
      scanner: "docker-policy",
      status: "completed",
      summary: { analysis: rejectedSummary(metadata), reasons }
    });
  }

  private cachePendingDecision(repository: string, digest: string, decision: ArtifactDecision) {
    return this.caches?.decision.set(
      cacheKeys.decision("docker", repository, digest),
      decision as unknown as Record<string, unknown>,
      CACHE_TTLS.decision
    );
  }

  private enqueueDockerScan(input: ResolveDockerInput, metadata: DockerImageMetadata, artifactId: string) {
    if (!this.scheduler) return Promise.resolve();
    this.logResolution("docker.scan.enqueued", input, metadata.digest, "pending");
    return this.scheduler.enqueue("analyze-artifact", buildAnalyzePayload(input, metadata, artifactId));
  }

  private logResolution(event: string, input: ResolveDockerInput, digest: string | null, status: string) {
    console.info(JSON.stringify({ scope: "docker", event, repository: input.repository, tag: input.tag, digest, status }));
  }
}

const resolvedResult = (
  artifactId: string,
  metadata: DockerImageMetadata,
  decision: ArtifactDecision
) =>
  toDockerResolveResponseDto({
    artifactId,
    requestedTag: metadata.tag,
    resolution: toResolution(metadata),
    decision
  });

const createMissingDigestResponse = (
  artifactId: string,
  requestedTag: string,
  decision: ArtifactDecision
) =>
  toDockerResolveResponseDto({
    artifactId,
    requestedTag,
    resolution: null,
    decision
  });

const toResolution = (metadata: DockerImageMetadata) => resolveDockerArtifact(metadata.repository, metadata.tag, metadata.digest);

const buildResolvedMetadata = (tag: string, metadata: DockerImageMetadata, current: Record<string, unknown>) => ({
  ...current,
  ecosystem: "docker",
  latestAnalysisSummary: current.latestAnalysisSummary ?? pendingSummary({ repository: metadata.repository, tag, mode: "observation" }, metadata),
  docker: buildDockerSummary(tag, metadata, current)
});

const buildDockerSummary = (tag: string, metadata: DockerImageMetadata, current: Record<string, unknown>) => ({
  ...(readDockerSummary(current) ?? {}),
  requestedTag: tag,
  resolvedDigest: metadata.digest,
  mediaType: metadata.mediaType ?? null,
  manifestKind: metadata.manifestKind ?? "unknown",
  manifestCount: metadata.manifestCount ?? null,
  platformCount: metadata.platformCount ?? null,
  lastResolvedAt: new Date().toISOString()
});

const buildPendingDecision = (
  artifactId: string,
  input: ResolveDockerInput,
  metadata: DockerImageMetadata,
  policy: Awaited<ReturnType<ScoringConfigRepository["getActive"]>>["policy"]
) => ({
  ...buildDecision(artifactId, pendingBreakdown(input, metadata), pendingReasons(input, metadata), policy, input.mode),
  source: "fallback" as const
});

const buildBlockedResolutionDecision = (
  artifactId: string,
  input: ResolveDockerInput,
  metadata: DockerImageMetadata,
  policy: Awaited<ReturnType<ScoringConfigRepository["getActive"]>>["policy"]
) => ({
  ...buildDecision(artifactId, blockedBreakdown(metadata), blockedReasons(metadata), policy, input.mode),
  source: "analysis" as const
});

const buildMissingDigestDecision = (
  artifactId: string,
  input: ResolveDockerInput,
  policy: Awaited<ReturnType<ScoringConfigRepository["getActive"]>>["policy"]
) => ({
  ...buildDecision(artifactId, blockedBreakdown(), [reason("digest-unavailable", `Docker tag ${input.tag} could not be resolved to an immutable digest`, true)], policy, input.mode),
  source: "fallback" as const
});

const pendingBreakdown = (input: ResolveDockerInput, metadata: DockerImageMetadata) => ({
  vulnerabilities: 30,
  supplyChain: input.tag === "latest" ? 35 : 15,
  provenance: metadata.digest ? 15 + indexPenalty(metadata) : 80,
  freshness: 15,
  maintenance: 15,
  reputation: 10,
  hygiene: metadata.manifestKind === "index" ? 30 : 25
});

const blockedBreakdown = (metadata?: DockerImageMetadata) => ({
  vulnerabilities: 70,
  supplyChain: 60,
  provenance: isForbiddenMediaType(metadata?.mediaType) ? 80 : 70,
  freshness: 10,
  maintenance: 20,
  reputation: 10,
  hygiene: hasEmptyIndex(metadata) ? 70 : 30
});

const pendingReasons = (input: ResolveDockerInput, metadata: DockerImageMetadata) => {
  const reasons = [reason("docker-scan-pending", `Docker digest ${metadata.digest} is awaiting asynchronous analysis`, false)];
  if (input.tag === "latest") reasons.push(reason("mutable-tag-request", "Mutable Docker tag requested", false));
  if (metadata.manifestKind === "index") reasons.push(reason("oci-image-index", `OCI image index resolves ${metadata.platformCount ?? 0} platform variants`, false));
  return reasons;
};

const blockedReasons = (metadata: DockerImageMetadata) => {
  if (isForbiddenMediaType(metadata.mediaType)) return [reason("unsupported-media-type", "Docker media type is not allowed by policy", true)];
  if (hasEmptyIndex(metadata)) return [reason("empty-manifest-index", "OCI image index does not expose any usable platform manifest", true)];
  return [reason("digest-unavailable", "Docker artifact cannot be resolved safely", true)];
};

const pendingSummary = (input: ResolveDockerInput, metadata: DockerImageMetadata): AnalysisSummary => ({
  status: "unavailable",
  scanner: "docker-policy",
  source: "docker-policy",
  resolvedDigest: metadata.digest,
  mediaType: metadata.mediaType,
  manifestKind: metadata.manifestKind,
  manifestCount: metadata.manifestCount,
  platformCount: metadata.platformCount,
  vulnerabilities: emptyVulnerabilities(),
  quarantined: false,
  unavailableReason: `Awaiting asynchronous scan for ${input.repository}:${input.tag}`,
  scanHistory: emptyHistory()
});

const rejectedSummary = (metadata: DockerImageMetadata): AnalysisSummary => ({
  status: "completed",
  scanner: "docker-policy",
  source: "docker-policy",
  resolvedDigest: metadata.digest,
  mediaType: metadata.mediaType,
  manifestKind: metadata.manifestKind,
  manifestCount: metadata.manifestCount,
  platformCount: metadata.platformCount,
  vulnerabilities: emptyVulnerabilities(),
  quarantined: false,
  scanHistory: emptyHistory()
});

const missingDigestSummary = (input: ResolveDockerInput): AnalysisSummary => ({
  status: "unavailable",
  scanner: "docker-policy",
  source: "docker-policy",
  mediaType: undefined,
  resolvedDigest: undefined,
  manifestKind: "unknown",
  manifestCount: 0,
  platformCount: 0,
  vulnerabilities: emptyVulnerabilities(),
  quarantined: false,
  unavailableReason: `Digest unavailable for ${input.repository}:${input.tag}`,
  scanHistory: emptyHistory()
});

const buildMissingDockerSummary = (input: ResolveDockerInput) => ({
  requestedTag: input.tag,
  resolvedDigest: null,
  mediaType: null,
  manifestKind: "unknown",
  manifestCount: 0,
  platformCount: 0,
  lastResolvedAt: new Date().toISOString(),
  lastSuccessfulScanAt: null
});

const emptyHistory = () => ({ totalScans: 0, successfulScans: 0 });
const emptyVulnerabilities = () => ({ critical: 0, high: 0, medium: 0, low: 0 });

const toIdentifier = (repository: string, tag: string, digest: string): ArtifactIdentifier => ({
  type: "docker",
  name: repository,
  tag,
  digest
});

const buildAnalyzePayload = (input: ResolveDockerInput, metadata: DockerImageMetadata, artifactId: string) => ({
  ecosystem: "docker",
  repository: input.repository,
  name: input.repository,
  tag: input.tag,
  digest: metadata.digest,
  mediaType: metadata.mediaType,
  manifestKind: metadata.manifestKind,
  manifestCount: metadata.manifestCount,
  platformCount: metadata.platformCount,
  artifactId
});

const readDockerSummary = (current: Record<string, unknown>) => current.docker as Record<string, unknown> | undefined;

const hasEmptyIndex = (metadata?: Pick<DockerImageMetadata, "manifestKind" | "manifestCount" | "platformCount">) => (
  metadata?.manifestKind === "index" &&
  ((metadata.manifestCount ?? 0) === 0 || (metadata.platformCount ?? 0) === 0)
);

const indexPenalty = (metadata: Pick<DockerImageMetadata, "manifestKind" | "manifestCount" | "platformCount">) => {
  if (metadata.manifestKind !== "index") return 0;
  if (hasEmptyIndex(metadata)) return 35;
  return (metadata.platformCount ?? 0) > 4 ? 18 : 10;
};

const isImmediatelyBlocked = (metadata: DockerImageMetadata) => (
  isForbiddenMediaType(metadata.mediaType) || hasEmptyIndex(metadata)
);

const isForbiddenMediaType = (mediaType?: string) => {
  if (!mediaType) return false;
  return !allowedMediaTypes.includes(mediaType);
};

const allowedMediaTypes: string[] = [
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json"
];

const reason = (code: string, message: string, blocking: boolean): RiskReason => ({ code, message, blocking });
