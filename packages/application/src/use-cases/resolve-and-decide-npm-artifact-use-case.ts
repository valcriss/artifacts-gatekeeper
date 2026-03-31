import {
  buildDecision,
  buildHardBlockingReasons,
  resolveNpmVersion,
  type ArtifactDecision,
  type ArtifactIdentifier,
  type ResolvedArtifact
} from "@gatekeeper/domain";
import type {
  AnalysisResultRepository,
  ArtifactAnalysisPort,
  ArtifactRepository,
  DecisionCachePort,
  DecisionRepository,
  JobSchedulerPort,
  MetadataCachePort,
  NpmRegistryPort,
  ResolutionCachePort,
  ScoringConfigRepository
} from "../index.js";
import {
  CACHE_TTLS,
  cacheKeys
} from "../index.js";
import type { NpmResolveResponseDto } from "../dto/resolve-artifact.js";
import { toNpmResolveResponseDto } from "../services/resolve-artifact-mapper.js";

const asRecord = <T>(value: T) => value as unknown as Record<string, unknown>;

interface ResolveInput {
  packageName: string;
  requestedRange?: string;
  mode: "observation" | "warn" | "enforce";
}

export class ResolveAndDecideNpmArtifactUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly decisions: DecisionRepository,
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly analyzer: ArtifactAnalysisPort,
    private readonly analyses: AnalysisResultRepository,
    private readonly npmRegistry: NpmRegistryPort,
    private readonly caches: {
      metadata: MetadataCachePort;
      decision: DecisionCachePort;
      resolution: ResolutionCachePort;
    },
    private readonly scheduler?: JobSchedulerPort
  ) {}

  async execute(
    input: ResolveInput & { eagerAnalysis?: boolean }
  ): Promise<NpmResolveResponseDto> {
    const metadata = await this.getMetadata(input.packageName);
    const versions = this.pickVersions(this.normalizeVersions(metadata), input.requestedRange);
    return this.findFirstAllowedResolution(input, versions, metadata);
  }

  private async getMetadata(packageName: string) {
    const cached = await this.caches.metadata.get(cacheKeys.metadata("npm", packageName));
    if (cached) return cached as unknown as Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>;
    const metadata = await this.npmRegistry.getPackageMetadata(packageName);
    await this.caches.metadata.set(
      cacheKeys.metadata("npm", packageName),
      asRecord(metadata),
      CACHE_TTLS.metadata
    );
    return metadata;
  }

  private normalizeVersions(
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>> | { latest?: string; versions?: string[] }
  ) {
    if (metadata.versions?.length) return metadata.versions;
    return metadata.latest ? [metadata.latest] : [];
  }

  private pickVersions(versions: string[], requestedRange?: string) {
    if (!requestedRange) return versions;
    return versions.filter((version) => isCompatibleVersion(version, requestedRange));
  }

  private async findFirstAllowedResolution(
    input: ResolveInput & { eagerAnalysis?: boolean },
    versions: string[],
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>
  ) {
    for (const version of versions.slice().reverse()) {
      const candidate = await this.evaluateCandidate(input, version, metadata);
      if (!candidate) continue;
      if (shouldReturnCandidate(input.requestedRange, version, candidate.decision.status)) {
        return mapCandidateToResolveResponse(input, candidate);
      }
    }
    return emptyResolveResponse(input.requestedRange);
  }

  private async evaluateCandidate(
    input: ResolveInput & { eagerAnalysis?: boolean },
    version: string,
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>
  ) {
    const resolution = resolveCandidate(input, version);
    if (!resolution) return null;
    const artifact = await this.artifacts.save(this.toArtifact(input.packageName, version));
    if (!input.eagerAnalysis) {
      const cached = await this.readCachedDecision(input.packageName, version);
      if (cached) return { resolution, decision: withSource(cached, "cache") };
      const persisted = await this.readPersistedDecision(artifact.id, input.packageName, version);
      if (persisted) return { resolution, decision: persisted };
    }
    const decision = await this.createCandidateDecision(artifact, input, version, resolution, metadata);
    return { resolution, decision };
  }

  private createCandidateDecision(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    input: ResolveInput & { eagerAnalysis?: boolean },
    version: string,
    resolution: ResolvedArtifact,
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>
  ) {
    return shouldAnalyzeSynchronously(input)
      ? this.createDecision(artifact, input, version, resolution, metadata)
      : this.createPendingDecision(artifact, input, version, resolution, metadata);
  }

  private async createDecision(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    input: ResolveInput & { eagerAnalysis?: boolean },
    version: string,
    resolution: ResolvedArtifact,
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>
  ) {
    const [policy, analysis, persistedArtifact] = await loadDecisionInputs(
      this.scoringConfigs,
      this.analyzer,
      artifact,
      this.toIdentifier(input.packageName, version)
    );
    const saved = await this.saveDecision(artifact.id, input, resolution, policy.policy, analysis);
    await this.persistOutputs(persistedArtifact, saved, analysis.analysisSummary, resolution, metadata, input.requestedRange);
    logNpmDecision(input.packageName, version, saved.source, saved.status);
    return saved;
  }

  private async createPendingDecision(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    input: ResolveInput & { eagerAnalysis?: boolean },
    version: string,
    resolution: ResolvedArtifact,
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>
  ) {
    const policy = await this.scoringConfigs.getActive();
    const pendingAnalysis = pendingAnalysisInput(input.packageName, version);
    const saved = await this.saveDecision(artifact.id, input, resolution, policy.policy, pendingAnalysis);
    await this.persistOutputs(artifact, saved, pendingAnalysis.analysisSummary, resolution, metadata, input.requestedRange);
    await this.recordAnalysis(artifact.id, pendingAnalysis.analysisSummary, resolution, saved.reasons);
    await this.enqueueAnalysis(input.packageName, version, artifact.id);
    logNpmDecision(input.packageName, version, saved.source, saved.status);
    return saved;
  }

  private async saveDecision(
    artifactId: string,
    input: ResolveInput,
    resolution: ResolvedArtifact,
    policy: Awaited<ReturnType<ScoringConfigRepository["getActive"]>>["policy"],
    analysis: Awaited<ReturnType<ArtifactAnalysisPort["analyze"]>>
  ) {
    const decision = this.buildResolvedDecision(
      artifactId,
      analysis,
      policy,
      input.mode,
      resolution,
      input.requestedRange
    );
    return this.decisions.save(decision);
  }

  private async persistOutputs(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    decision: ArtifactDecision,
    analysisSummary: Awaited<ReturnType<ArtifactAnalysisPort["analyze"]>>["analysisSummary"],
    resolution: ResolvedArtifact,
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>,
    requestedRange?: string
  ) {
    await this.persistArtifactMetadata(artifact, analysisSummary, resolution, metadata);
    if (analysisSummary?.status !== "unavailable" || analysisSummary?.unavailableReason !== "Awaiting asynchronous npm analysis") {
      await this.recordAnalysis(artifact.id, analysisSummary, resolution, decision.reasons);
    }
    await this.cacheDecision(artifact.identifier.name, artifact.identifier.version ?? "latest", decision);
    await this.cacheResolution(artifact.identifier.name, requestedRange, resolution);
  }

  private buildResolvedDecision(
    artifactId: string,
    analysis: Awaited<ReturnType<ArtifactAnalysisPort["analyze"]>>,
    policy: Awaited<ReturnType<ScoringConfigRepository["getActive"]>>["policy"],
    mode: ResolveInput["mode"],
    resolution: ResolvedArtifact,
    requestedRange?: string
  ) {
    const reasons = buildHardBlockingReasons(analysis, analysis.reasons);
    const calculated = buildDecision(artifactId, analysis, reasons, policy, mode);
    const source = requestedRange && requestedRange !== resolution.resolvedVersion ? "fallback" : "analysis";
    return withSource(calculated, source);
  }

  private enqueueAnalysis(packageName: string, version: string, artifactId: string) {
    if (!this.scheduler) return Promise.resolve();
    return this.scheduler.enqueue("analyze-artifact", {
      ecosystem: "npm",
      artifactId,
      name: packageName,
      packageName,
      version,
      requestedVersionOrTag: version,
      resolvedVersionOrDigest: version
    });
  }

  private async recordAnalysis(
    artifactId: string,
    analysisSummary: Awaited<ReturnType<ArtifactAnalysisPort["analyze"]>>["analysisSummary"],
    resolution: ResolvedArtifact,
    reasons: ArtifactDecision["reasons"]
  ) {
    await this.analyses.create({
      artifactId,
      scanner: "trivy",
      status: analysisSummary?.status === "unavailable" ? "failed" : "completed",
      errorMessage: analysisSummary?.unavailableReason,
      summary: { analysis: analysisSummary, resolution, reasons }
    });
  }

  private persistArtifactMetadata(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    analysisSummary: Awaited<ReturnType<ArtifactAnalysisPort["analyze"]>>["analysisSummary"],
    resolution: ResolvedArtifact,
    metadata: Awaited<ReturnType<NpmRegistryPort["getPackageMetadata"]>>
  ) {
    return this.artifacts.save({
      id: artifact.id,
      catalogKey: artifact.catalogKey,
      identifier: artifact.identifier,
      metadata: {
        ...artifact.metadata,
        registryMetadata: metadata,
        resolvedVersion: resolution.resolvedVersion,
        latestAnalysisSummary: analysisSummary ?? null
      }
    });
  }

  private async cacheDecision(packageName: string, version: string, decision: ArtifactDecision) {
    await this.caches.decision.set(
      cacheKeys.decision("npm", packageName, version),
      asRecord(decision),
      CACHE_TTLS.decision
    );
  }

  private async cacheResolution(
    packageName: string,
    requestedRange: string | undefined,
    resolution: ResolvedArtifact
  ) {
    const key = cacheKeys.resolution("npm", packageName, requestedRange);
    await this.caches.resolution.set(key, asRecord(resolution), CACHE_TTLS.resolution);
  }

  private async readCachedDecision(packageName: string, version: string) {
    const cached = await this.caches.decision.get(cacheKeys.decision("npm", packageName, version));
    return cached ? (cached as unknown as ArtifactDecision) : null;
  }

  private async readPersistedDecision(artifactId: string, packageName: string, version: string) {
    if (typeof this.decisions.findLatestByArtifactId !== "function") return null;
    const persisted = await this.decisions.findLatestByArtifactId(artifactId);
    if (!persisted) return null;
    await this.cacheDecision(packageName, version, persisted);
    return persisted;
  }

  private toArtifact(packageName: string, version: string) {
    return {
      catalogKey: `npm:${packageName}:${version}`,
      identifier: this.toIdentifier(packageName, version),
      metadata: { ecosystem: "npm", requestedVersion: version }
    };
  }

  private toIdentifier(packageName: string, version: string): ArtifactIdentifier {
    return { type: "npm", name: packageName, version };
  }
}

const withSource = (decision: ArtifactDecision, source: ArtifactDecision["source"]): ArtifactDecision => ({
  ...decision,
  source
});

const shouldReturnCandidate = (
  requestedRange: string | undefined,
  version: string,
  status: ArtifactDecision["status"]
) => status !== "blocked" || requestedRange === version;

const shouldAnalyzeSynchronously = (input: ResolveInput & { eagerAnalysis?: boolean }) =>
  input.eagerAnalysis || isPinnedVersionRequest(input.requestedRange);

const isPinnedVersionRequest = (requestedRange?: string) =>
  Boolean(requestedRange && !requestedRange.startsWith("^") && !requestedRange.startsWith("~"));

const mapCandidateToResolveResponse = (
  input: ResolveInput,
  candidate: { resolution: ResolvedArtifact; decision: ArtifactDecision }
) => toNpmResolveResponseDto({
  requestedRange: input.requestedRange,
  resolution: candidate.resolution,
  decision: candidate.decision
});

const emptyResolveResponse = (requestedRange?: string) =>
  toNpmResolveResponseDto({
    requestedRange,
    resolution: null,
    decision: null
  });

const pendingAnalysisInput = (packageName: string, version: string) => ({
  vulnerabilities: 25,
  supplyChain: 20,
  provenance: 15,
  freshness: 10,
  maintenance: 10,
  reputation: 10,
  hygiene: 10,
  malicious: false,
  quarantined: false,
  analysisSummary: pendingSummary(version),
  reasons: [pendingReason(packageName, version)]
});

const pendingSummary = (version: string) => ({
  status: "unavailable" as const,
  scanner: "trivy" as const,
  source: "trivy" as const,
  resolvedVersion: version,
  vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
  quarantined: false,
  unavailableReason: "Awaiting asynchronous npm analysis"
});

const pendingReason = (packageName: string, version: string) => ({
  code: "npm-scan-pending",
  message: `${packageName}@${version} is awaiting asynchronous analysis`,
  blocking: false
});

const resolveCandidate = (input: ResolveInput, version: string) =>
  resolveNpmVersion(input.packageName, [version], version, input.requestedRange ?? version);

const loadDecisionInputs = (
  scoringConfigs: ScoringConfigRepository,
  analyzer: ArtifactAnalysisPort,
  artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
  identifier: ArtifactIdentifier
) =>
  Promise.all([
    scoringConfigs.getActive(),
    analyzer.analyze(identifier),
    Promise.resolve(artifact)
  ]);

const logNpmDecision = (packageName: string, version: string, source: string, status: string) => {
  console.info(JSON.stringify({
    scope: "decision",
    event: "decision.generated",
    ecosystem: "npm",
    packageName,
    version,
    source,
    status
  }));
};

const isCompatibleVersion = (version: string, requestedRange: string) => {
  if (!requestedRange.startsWith("^") && !requestedRange.startsWith("~")) {
    return version === requestedRange;
  }
  const expected = parseSemver(requestedRange.slice(1));
  const candidate = parseSemver(version);
  if (!expected || !candidate) return false;
  if (requestedRange.startsWith("^")) return matchesCaretRange(candidate, expected);
  return matchesTildeRange(candidate, expected);
};

const parseSemver = (value: string) => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (!match) return null;
  return match.slice(1).map(Number) as [number, number, number];
};

const matchesCaretRange = (
  candidate: [number, number, number],
  expected: [number, number, number]
) => candidate[0] === expected[0] && compareVersion(candidate, expected) >= 0;

const matchesTildeRange = (
  candidate: [number, number, number],
  expected: [number, number, number]
) => candidate[0] === expected[0] && candidate[1] === expected[1] && compareVersion(candidate, expected) >= 0;

const compareVersion = (
  candidate: [number, number, number],
  expected: [number, number, number]
) => {
  if (candidate[0] !== expected[0]) return candidate[0] - expected[0];
  if (candidate[1] !== expected[1]) return candidate[1] - expected[1];
  return candidate[2] - expected[2];
};
