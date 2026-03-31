import {
  buildDecision,
  type ArtifactDecision,
  type ArtifactFile,
  type ArtifactIdentifier,
  resolvePythonArtifact,
  type RiskReason,
  type ScoringPolicy
} from "@gatekeeper/domain";
import type {
  DecisionCachePort,
  MetadataCachePort,
  ResolutionCachePort
} from "../ports/cache-ports.js";
import type { AnalysisResultRepository } from "../ports/analysis-result-repository.js";
import type { ArtifactFileRepository } from "../ports/artifact-file-repository.js";
import type { ArtifactRepository, DecisionRepository } from "../ports/artifact-repository.js";
import type { PythonArtifactFile, PythonRegistryPort } from "../ports/registry-ports.js";
import type { ScoringConfigRepository } from "../ports/scoring-config-repository.js";
import { CACHE_TTLS, cacheKeys } from "../services/cache-policy.js";
import type { PythonResolveResponseDto } from "../dto/resolve-artifact.js";
import { toPythonResolveResponseDto } from "../services/resolve-artifact-mapper.js";

interface ResolvePythonInput {
  packageName: string;
  version: string;
  pythonVersion?: string;
  platform?: string;
  allowSourceDistributions?: boolean;
  mode: "observation" | "warn" | "enforce";
}

interface ResolvePythonResult {
  resolution: Awaited<ReturnType<typeof resolvePythonArtifact>>;
  decision: ArtifactDecision;
  artifactId: string;
}

export class ResolvePythonArtifactUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly artifactFiles: ArtifactFileRepository,
    private readonly decisions: DecisionRepository,
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly analyses: AnalysisResultRepository,
    private readonly pythonRegistry: PythonRegistryPort,
    private readonly caches?: {
      metadata: MetadataCachePort;
      decision: DecisionCachePort;
      resolution: ResolutionCachePort;
    }
  ) {}

  async execute(input: ResolvePythonInput): Promise<PythonResolveResponseDto> {
    const metadata = await this.getMetadata(input.packageName);
    const versionFiles = this.selectVersionFiles(metadata.files, input.version);
    const artifact = await this.saveArtifact(input, metadata.versions);
    await this.persistFiles(artifact.id, versionFiles);
    const resolution = this.resolve(input, versionFiles);
    const cached = await this.readCachedDecision(artifact.id, input);
    if (cached?.decision && cached.resolution) return this.toResponse(input.version, cached);
    const policy = await this.scoringConfigs.getActive();
    const decision = await this.saveDecision(artifact.id, input, versionFiles, resolution, policy.policy);
    await this.persistArtifactMetadata(artifact, input, resolution, versionFiles);
    await this.recordAnalysis(artifact.id, input, versionFiles, resolution, decision);
    await this.cacheOutputs(input, decision, resolution);
    this.logDecision(input, resolution, decision);
    return this.toResponse(input.version, { artifactId: artifact.id, resolution, decision });
  }

  private async getMetadata(packageName: string) {
    const key = cacheKeys.metadata("pypi", packageName);
    const cached = await this.caches?.metadata.get(key);
    if (cached) return cached as unknown as Awaited<ReturnType<PythonRegistryPort["getPackageMetadata"]>>;
    const metadata = await this.pythonRegistry.getPackageMetadata(packageName);
    await this.caches?.metadata.set(key, metadata as unknown as Record<string, unknown>, CACHE_TTLS.metadata);
    return metadata;
  }

  private selectVersionFiles(files: PythonArtifactFile[], version: string) {
    return files.filter((file) => file.version === version);
  }

  private async persistFiles(artifactId: string, files: PythonArtifactFile[]) {
    await this.artifactFiles.replaceForArtifact(artifactId, toDomainFiles(files));
    this.logFilesPersisted(artifactId, files);
  }

  private saveArtifact(input: ResolvePythonInput, versions: string[]) {
    return this.artifacts.save({
      catalogKey: `python:${input.packageName}:${input.version}`,
      identifier: this.toIdentifier(input.packageName, input.version),
      metadata: { ecosystem: "python", availableVersions: versions }
    });
  }

  private resolve(input: ResolvePythonInput, files: PythonArtifactFile[]) {
    return resolvePythonArtifact(
      input.packageName,
      input.version,
      toDomainFiles(files.filter((file) => !file.yanked)),
      input
    );
  }

  private async saveDecision(
    artifactId: string,
    input: ResolvePythonInput,
    files: PythonArtifactFile[],
    resolution: ResolvePythonResult["resolution"],
    policy: ScoringPolicy
  ) {
    const decision = buildDecision(
      artifactId,
      buildBreakdown(files, resolution),
      buildReasons(input, files, resolution),
      policy,
      input.mode
    );
    return this.decisions.save(decision);
  }

  private persistArtifactMetadata(
    artifact: Awaited<ReturnType<ArtifactRepository["save"]>>,
    input: ResolvePythonInput,
    resolution: ResolvePythonResult["resolution"],
    files: PythonArtifactFile[]
  ) {
    return this.artifacts.save({
      id: artifact.id,
      catalogKey: artifact.catalogKey,
      identifier: artifact.identifier,
      metadata: {
        ...artifact.metadata,
        latestAnalysisSummary: createAnalysisSummary(resolution, files),
        python: buildPythonSummary(input, resolution, files)
      }
    });
  }

  private recordAnalysis(
    artifactId: string,
    input: ResolvePythonInput,
    files: PythonArtifactFile[],
    resolution: ResolvePythonResult["resolution"],
    decision: ArtifactDecision
  ) {
    const summary = createAnalysisSummary(resolution, files);
    return this.analyses.create({
      artifactId,
      scanner: "python-policy",
      status: "completed",
      summary: { analysis: summary, options: summarizeOptions(input), reasons: decision.reasons }
    });
  }

  private toIdentifier(packageName: string, version: string): ArtifactIdentifier {
    return { type: "python", name: packageName, version };
  }

  private async readCachedDecision(artifactId: string, input: ResolvePythonInput) {
    const decisionKey = cacheKeys.decision("pypi", input.packageName, input.version);
    const resolutionKey = pythonResolutionKey(input);
    const cachedDecision = await this.caches?.decision.get(decisionKey);
    const cachedResolution = await this.caches?.resolution.get(resolutionKey);
    if (!cachedDecision || !cachedResolution) return null;
    return {
      artifactId,
      decision: cachedDecision as unknown as ArtifactDecision,
      resolution: cachedResolution as unknown as ResolvePythonResult["resolution"]
    };
  }

  private async cacheOutputs(
    input: ResolvePythonInput,
    decision: ArtifactDecision,
    resolution: ResolvePythonResult["resolution"]
  ) {
    if (!this.caches) return;
    await this.caches.decision.set(
      cacheKeys.decision("pypi", input.packageName, input.version),
      decision as unknown as Record<string, unknown>,
      CACHE_TTLS.decision
    );
    if (!resolution) return;
    await this.caches.resolution.set(
      pythonResolutionKey(input),
      resolution as unknown as Record<string, unknown>,
      CACHE_TTLS.resolution
    );
  }

  private toResponse(requestedVersion: string, result: ResolvePythonResult): PythonResolveResponseDto {
    return toPythonResolveResponseDto({
      artifactId: result.artifactId,
      requestedVersion,
      resolution: result.resolution,
      decision: result.decision
    });
  }

  private logFilesPersisted(artifactId: string, files: PythonArtifactFile[]) {
    console.info(JSON.stringify({
      scope: "python",
      event: "python.files.persisted",
      artifactId,
      fileCount: files.length
    }));
  }

  private logDecision(
    input: ResolvePythonInput,
    resolution: ResolvePythonResult["resolution"],
    decision: ArtifactDecision
  ) {
    this.logGeneratedDecision(input, resolution, decision);
    this.logPythonResolution(input, resolution);
  }

  private logGeneratedDecision(
    input: ResolvePythonInput,
    resolution: ResolvePythonResult["resolution"],
    decision: ArtifactDecision
  ) {
    console.info(JSON.stringify(buildDecisionLog(input, resolution, decision)));
  }

  private logPythonResolution(
    input: ResolvePythonInput,
    resolution: ResolvePythonResult["resolution"]
  ) {
    console.info(JSON.stringify(buildPythonResolutionLog(input, resolution)));
  }
}

const toDomainFiles = (files: PythonArtifactFile[]): ArtifactFile[] =>
  files.map((file) => ({
    name: file.name,
    version: file.version,
    kind: file.kind,
    platform: file.platform,
    requiresPython: file.requiresPython,
    yanked: file.yanked
  }));

const buildBreakdown = (
  files: PythonArtifactFile[],
  resolution: ResolvePythonResult["resolution"]
) => ({
  vulnerabilities: 0,
  supplyChain: resolution?.file?.kind === "sdist" ? 55 : 10,
  provenance: files.some((file) => file.yanked) ? 60 : 10,
  freshness: 10,
  maintenance: files.length <= 1 ? 20 : 5,
  reputation: 10,
  hygiene: hasIncompleteMetadata(files, resolution) ? 40 : 10
});

const buildReasons = (
  input: ResolvePythonInput,
  files: PythonArtifactFile[],
  resolution: ResolvePythonResult["resolution"]
) => {
  const reasons = collectBlockingReasons(input, files, resolution);
  return [...reasons, ...collectInformationalReasons(files, resolution)];
};

const collectBlockingReasons = (
  input: ResolvePythonInput,
  files: PythonArtifactFile[],
  resolution: ResolvePythonResult["resolution"]
) => {
  if (!files.length || files.every((file) => file.yanked)) return [reason("yanked-release", "Requested Python release is yanked", true)];
  if (resolution) return [];
  if (hasCompatibleSdistOnly(input, files)) {
    return [reason("source-distribution-forbidden", "Only source distributions are compatible and policy forbids them", true)];
  }
  return [reason("no-compatible-python-file", "No compatible Python artifact file is available for the requested runtime", true)];
};

const collectInformationalReasons = (
  files: PythonArtifactFile[],
  resolution: ResolvePythonResult["resolution"]
) => {
  const reasons: RiskReason[] = [];
  if (resolution?.file?.kind === "sdist") reasons.push(reason("source-distribution-selected", "A source distribution was selected for this release", false));
  if (resolution?.file?.requiresPython) reasons.push(reason("python-runtime-constrained", `Artifact declares ${resolution.file.requiresPython}`, false));
  if (hasIncompleteMetadata(files, resolution)) reasons.push(reason("python-metadata-incomplete", "Release metadata is incomplete for one or more Python files", false));
  return reasons;
};

const hasCompatibleSdistOnly = (input: ResolvePythonInput, files: PythonArtifactFile[]) => {
  const resolved = resolvePythonArtifact(input.packageName, input.version, toDomainFiles(files), {
    pythonVersion: input.pythonVersion,
    platform: input.platform,
    allowSourceDistributions: true
  });
  return resolved?.file?.kind === "sdist" && input.allowSourceDistributions === false;
};

const hasIncompleteMetadata = (
  files: PythonArtifactFile[],
  resolution: ResolvePythonResult["resolution"]
) => {
  const selected = files.find((file) => file.name === resolution?.file?.name);
  if (!selected) return files.some((file) => !file.requiresPython);
  return !selected.requiresPython || (selected.kind === "wheel" && !selected.platform);
};

const createAnalysisSummary = (
  resolution: ResolvePythonResult["resolution"],
  files: PythonArtifactFile[]
): {
  status: "completed";
  scanner: "python-policy";
  source: "python-policy";
  resolvedVersion?: string;
  vulnerabilities: { critical: 0; high: 0; medium: 0; low: 0 };
  quarantined: boolean;
  unavailableReason?: string;
} => ({
  status: "completed",
  scanner: "python-policy",
  source: "python-policy",
  resolvedVersion: resolution?.resolvedVersion,
  vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
  quarantined: files.every((file) => file.yanked),
  unavailableReason: resolution ? undefined : "No compatible Python file could be resolved"
});

const summarizeOptions = (input: ResolvePythonInput) => ({
  pythonVersion: input.pythonVersion ?? null,
  platform: input.platform ?? null,
  allowSourceDistributions: input.allowSourceDistributions ?? true
});

const buildPythonSummary = (
  input: ResolvePythonInput,
  resolution: ResolvePythonResult["resolution"],
  files: PythonArtifactFile[]
) => ({
  selectedFile: resolution?.file?.name ?? null,
  selectedKind: resolution?.file?.kind ?? null,
  runtime: input.pythonVersion ?? null,
  platform: input.platform ?? null,
  selectedRequiresPython: resolution?.file?.requiresPython ?? null,
  yankedFiles: files.filter((file) => file.yanked).length
});

const pythonResolutionKey = (input: ResolvePythonInput) => {
  const runtime = input.pythonVersion ?? "default";
  const platform = input.platform ?? "any";
  return cacheKeys.resolution("pypi", input.packageName, `${input.version}:${runtime}:${platform}`);
};

const buildDecisionLog = (
  input: ResolvePythonInput,
  resolution: ResolvePythonResult["resolution"],
  decision: ArtifactDecision
) => ({
  scope: "decision",
  event: "decision.generated",
  ecosystem: "python",
  packageName: input.packageName,
  version: input.version,
  status: decision.status,
  selectedKind: resolution?.file?.kind ?? null
});

const buildPythonResolutionLog = (
  input: ResolvePythonInput,
  resolution: ResolvePythonResult["resolution"]
) => ({
  scope: "python",
  event: resolution ? "python.resolution.selected" : "python.resolution.blocked",
  packageName: input.packageName,
  version: input.version,
  pythonVersion: input.pythonVersion ?? null,
  platform: input.platform ?? null,
  selectedFile: resolution?.file?.name ?? null
});

const reason = (code: string, message: string, blocking: boolean): RiskReason => ({
  code,
  message,
  blocking
});
