import {
  buildDecision,
  buildHardBlockingReasons,
  type ArtifactIdentifier,
  type ArtifactDecision,
  type RiskReason
} from "@gatekeeper/domain";
import type {
  AnalyzeArtifactResultDto,
  ArtifactAnalysisPort,
  ArtifactRepository,
  AnalysisResultRepository,
  DecisionCachePort,
  DecisionRepository,
  MetadataCachePort,
  NpmRegistryPort,
  ResolutionCachePort,
  ScoringConfigRepository
} from "../index.js";
import {
  cacheKeys,
  mapAnalyzeDecision,
  ResolveAndDecideNpmArtifactUseCase,
  toAnalyzeArtifactResultDto,
  toAnalyzeArtifactSummary
} from "../index.js";

export class AnalyzeArtifactUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly decisions: DecisionRepository,
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly analyzer: ArtifactAnalysisPort,
    private readonly defaultMode: "observation" | "warn" | "enforce",
    private readonly analyses?: AnalysisResultRepository,
    private readonly caches?: {
      metadata: MetadataCachePort;
      decision: DecisionCachePort;
      resolution: ResolutionCachePort;
    },
    private readonly npmRegistry?: NpmRegistryPort
  ) {}

  async execute(
    identifier: ArtifactIdentifier,
    mode: "observation" | "warn" | "enforce" = this.defaultMode
  ): Promise<AnalyzeArtifactResultDto> {
    if (identifier.type === "npm" && this.caches && this.npmRegistry && this.analyses) {
      return this.delegateToNpm(identifier, mode);
    }
    const cached = await this.readCachedDecision(identifier);
    if (cached) return this.cachedResult(identifier, cached);
    return this.analyzeDirectly(identifier, mode);
  }

  private async delegateToNpm(
    identifier: ArtifactIdentifier,
    mode: "observation" | "warn" | "enforce"
  ) {
    return new ResolveAndDecideNpmArtifactUseCase(
      this.artifacts,
      this.decisions,
      this.scoringConfigs,
      this.analyzer,
      this.analyses!,
      this.npmRegistry!,
      this.caches!
    ).execute({
      packageName: identifier.name,
      requestedRange: identifier.version,
      mode,
      eagerAnalysis: true
    }).then(async (result) => this.mapDelegatedResult(identifier, result));
  }

  private async analyzeDirectly(
    identifier: ArtifactIdentifier,
    mode: "observation" | "warn" | "enforce"
  ) {
    const artifact = await this.persistArtifact(identifier);
    const policy = await this.scoringConfigs.getActive();
    const analysis = await this.analyzer.analyze(identifier);
    const reasons = buildHardBlockingReasons(analysis, analysis.reasons);
    const decision = await this.decisions.save(
      buildDecision(artifact.id, analysis, reasons, policy.policy, mode)
    );
    return toAnalyzeArtifactResultDto({
      artifact,
      ecosystem: identifier.type,
      decision: mapAnalyzeDecision(decision),
      analysisSummary: toAnalyzeArtifactSummary(artifact, analysis.analysisSummary ?? null, decision)
    });
  }

  private persistArtifact(identifier: ArtifactIdentifier) {
    return this.artifacts.save({
      catalogKey: `${identifier.type}:${identifier.name}:${identifier.version ?? "latest"}`,
      identifier,
      metadata: {}
    });
  }

  private async readCachedDecision(identifier: ArtifactIdentifier) {
    const key = cacheKeys.decision(
      identifier.type,
      identifier.name,
      identifier.version ?? identifier.tag ?? "latest"
    );
    const cached = await this.caches?.decision.get(key);
    return cached ? (cached as unknown as ArtifactDecision) : null;
  }

  private cachedResult(
    identifier: ArtifactIdentifier,
    cached: ArtifactDecision
  ): AnalyzeArtifactResultDto {
    const decision = mapAnalyzeDecision(cached);
    return toAnalyzeArtifactResultDto({
      artifact: null,
      ecosystem: identifier.type,
      decision,
      analysisSummary: cachedAnalysisSummary(identifier, cached)
    });
  }

  private async mapDelegatedResult(
    identifier: ArtifactIdentifier,
    result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
  ) {
    const artifact = result.artifactId ? await this.artifacts.findById(result.artifactId) : null;
    return toAnalyzeArtifactResultDto({
      artifact,
      ecosystem: identifier.type,
      decision: result.decision,
      analysisSummary: delegatedAnalysisSummary(artifact, result)
    });
  }
}

const cachedAnalysisSummary = (
  identifier: ArtifactIdentifier,
  cached: ArtifactDecision
) => ({
  source: "cache",
  effectiveStatus: cached.effectiveStatus,
  topReasons: cached.reasons.slice(0, 3),
  scanStatus: "pending",
  scanner: null,
  resolvedVersion: identifier.version ?? null,
  resolvedDigest: identifier.digest ?? null,
  vulnerabilities: null,
  unavailableReason: null,
  quarantined: false,
  whyBlocked: blockingReasons(cached)
});

const delegatedAnalysisSummary = (
  artifact: Awaited<ReturnType<ArtifactRepository["findById"]>>,
  result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
) => artifact
  ? {
      ...toAnalyzeArtifactSummary(artifact, null, null),
      ...baseDelegatedSummary(result)
    }
  : {
      ...baseDelegatedSummary(result),
      scanStatus: "pending",
      scanner: null,
      resolvedVersion: result.resolution?.resolvedVersion ?? null,
      vulnerabilities: null,
      unavailableReason: null,
      quarantined: false
    };

const baseDelegatedSummary = (
  result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
) => ({
  source: result.decision?.source ?? "analysis-pending",
  effectiveStatus: result.decision?.effectiveStatus ?? "approved",
  topReasons: result.decision?.reasons.slice(0, 3) ?? [],
  whyBlocked: result.decision ? blockingReasons(result.decision) : []
});

const blockingReasons = (
  decision: { status: string; reasons: RiskReason[] }
): RiskReason[] => decision.status === "blocked" ? decision.reasons.filter((reason) => reason.blocking) : [];
