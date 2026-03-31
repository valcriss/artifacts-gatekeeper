import {
  CACHE_TTLS,
  cacheKeys,
  toRefreshArtifactMetadataResultDto,
  type ArtifactRepository,
  type ArtifactFileRepository,
  type DecisionCachePort,
  type DockerImageMetadata,
  type DockerRegistryPort,
  type MetadataCachePort,
  type NpmPackageMetadata,
  type NpmRegistryPort,
  type PythonPackageMetadata,
  type PythonRegistryPort,
  type ResolutionCachePort,
  type JobSchedulerPort,
  type RefreshArtifactMetadataResultDto
} from "../index.js";
const asRecord = <T>(value: T) => value as unknown as Record<string, unknown>;

export class RefreshArtifactMetadataUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly artifactFiles: ArtifactFileRepository,
    private readonly npmRegistry: NpmRegistryPort,
    private readonly pythonRegistry: PythonRegistryPort,
    private readonly dockerRegistry: DockerRegistryPort,
    private readonly metadataCache: MetadataCachePort,
    private readonly decisionCache: DecisionCachePort,
    private readonly resolutionCache: ResolutionCachePort,
    private readonly scheduler?: JobSchedulerPort
  ) {}

  async execute(artifactId: string): Promise<RefreshArtifactMetadataResultDto | null> {
    const artifact = await this.artifacts.findById(artifactId);
    if (!artifact) return null;
    logMetadataRefresh(artifactId, artifact.identifier.type, artifact.identifier.name);
    if (artifact.identifier.type === "docker") return this.refreshDocker(artifact);
    if (artifact.identifier.type === "python") return this.refreshPython(artifactId, artifact);
    if (artifact.identifier.type !== "npm") return null;
    return this.refreshNpm(artifactId, artifact);
  }

  private async refreshNpm(
    artifactId: string,
    artifact: {
      id: string;
      catalogKey: string;
      identifier: { name: string; version?: string };
      metadata: Record<string, unknown>;
    }
  ) {
    const metadata = await this.refreshNpmMetadata(artifact);
    const analysisEnqueued = await this.scheduleNpmAnalysis(
      artifactId,
      artifact.identifier.name,
      artifact.identifier.version,
      metadata.latest
    );
    return npmRefreshResult(artifactId, artifact.identifier.version, metadata.latest, analysisEnqueued);
  }

  private async refreshPython(
    artifactId: string,
    artifact: {
      id: string;
      catalogKey: string;
      identifier: { name: string; version?: string };
      metadata: Record<string, unknown>;
    }
  ) {
    const metadata = await this.pythonRegistry.getPackageMetadata(artifact.identifier.name);
    const { version, files } = resolvePythonRefreshTarget(artifact, metadata);
    await this.persistRefreshedPythonFiles(artifactId, artifact, metadata, version, files);
    const analysisEnqueued = await this.schedulePythonAnalysis(
      artifactId,
      artifact.identifier.name,
      version,
      artifact.metadata
    );
    return pythonRefreshResult(artifactId, version, files[0]?.name ?? version, analysisEnqueued);
  }

  private async refreshDocker(artifact: {
    id: string;
    catalogKey: string;
    identifier: { name: string; tag?: string; digest?: string; type: string };
    metadata: Record<string, unknown>;
  }) {
    const tag = artifact.identifier.tag ?? readRequestedTag(artifact.metadata) ?? "latest";
    const metadata = await this.dockerRegistry.resolveTag(artifact.identifier.name, tag);
    await this.invalidateDockerCaches(artifact.identifier.name, tag, artifact.identifier.digest ?? metadata.digest);
    await this.persistDockerMetadata(toDockerArtifact(artifact), metadata, tag);
    await this.cacheDockerMetadata(artifact.identifier.name, tag, metadata);
    const analysisEnqueued = await this.scheduleDockerAnalysis(
      artifact.id,
      artifact.identifier.name,
      tag,
      metadata
    );
    return dockerRefreshResult(artifact.id, tag, metadata.digest, analysisEnqueued);
  }

  private async refreshNpmMetadata(artifact: {
    id: string;
    catalogKey: string;
    identifier: { name: string; version?: string };
    metadata: Record<string, unknown>;
  }) {
    const metadata = await this.npmRegistry.getPackageMetadata(artifact.identifier.name);
    await this.invalidateNpmCaches(artifact.identifier.name, artifact.identifier.version, metadata.latest);
    await this.persistNpmMetadata(artifact, metadata);
    await this.cacheNpmMetadata(artifact.identifier.name, metadata);
    return metadata;
  }

  private async persistRefreshedPythonFiles(
    artifactId: string,
    artifact: {
      id: string;
      catalogKey: string;
      identifier: { name: string; version?: string };
      metadata: Record<string, unknown>;
    },
    metadata: PythonPackageMetadata,
    version: string,
    files: PythonPackageMetadata["files"]
  ) {
    await this.invalidatePythonCaches(artifact.identifier.name, version, artifact.metadata);
    await this.artifactFiles.replaceForArtifact(artifactId, toArtifactFiles(files));
    await this.persistPythonMetadata(artifact, metadata, version, files);
    await this.cachePythonMetadata(artifact.identifier.name, metadata);
  }

  private async invalidateNpmCaches(packageName: string, version?: string, latest?: string) {
    await this.metadataCache.delete(cacheKeys.metadata("npm", packageName));
    await this.resolutionCache.delete(cacheKeys.resolution("npm", packageName));
    if (!version && !latest) return;
    const key = cacheKeys.decision("npm", packageName, version ?? latest!);
    await this.decisionCache.delete(key);
  }

  private async invalidateDockerCaches(repository: string, tag: string, digest: string) {
    await this.metadataCache.delete(cacheKeys.metadata("docker", `${repository}:${tag}`));
    await this.resolutionCache.delete(cacheKeys.resolution("docker", repository, tag));
    await this.decisionCache.delete(cacheKeys.decision("docker", repository, digest));
  }

  private async invalidatePythonCaches(
    packageName: string,
    version: string,
    metadata: Record<string, unknown>
  ) {
    const runtime = readPythonSummary(metadata)?.runtime ?? "default";
    const platform = readPythonSummary(metadata)?.platform ?? "any";
    await this.metadataCache.delete(cacheKeys.metadata("pypi", packageName));
    await this.decisionCache.delete(cacheKeys.decision("pypi", packageName, version));
    await this.resolutionCache.delete(cacheKeys.resolution("pypi", packageName, `${version}:${runtime}:${platform}`));
  }

  private persistNpmMetadata(
    artifact: {
      id: string;
      catalogKey: string;
      identifier: { name: string };
      metadata: Record<string, unknown>;
    },
    metadata: NpmPackageMetadata
  ) {
    return this.artifacts.save({
      id: artifact.id,
      catalogKey: artifact.catalogKey,
      identifier: artifact.identifier as never,
      metadata: { ...artifact.metadata, registryMetadata: metadata }
    });
  }

  private persistPythonMetadata(
    artifact: {
      id: string;
      catalogKey: string;
      identifier: { name: string; version?: string; type?: string };
      metadata: Record<string, unknown>;
    },
    metadata: PythonPackageMetadata,
    version: string,
    files: PythonPackageMetadata["files"]
  ) {
    const identifier = pythonIdentifier(artifact.identifier.name, version);
    const nextMetadata = pythonMetadataPayload(artifact.metadata, metadata, version, files);
    return this.artifacts.save({
      id: artifact.id,
      catalogKey: artifact.catalogKey,
      identifier,
      metadata: nextMetadata
    });
  }

  private persistDockerMetadata(
    artifact: {
      id: string;
      catalogKey: string;
      identifier: { name: string; type: "docker"; tag?: string; digest?: string };
      metadata: Record<string, unknown>;
    },
    metadata: DockerImageMetadata,
    tag: string
  ) {
    return this.artifacts.save(persistedDockerMetadata(artifact, metadata, tag));
  }

  private cacheNpmMetadata(packageName: string, metadata: NpmPackageMetadata) {
    return this.metadataCache.set(
      cacheKeys.metadata("npm", packageName),
      asRecord(metadata),
      CACHE_TTLS.metadata
    );
  }

  private cacheDockerMetadata(repository: string, tag: string, metadata: DockerImageMetadata) {
    return this.metadataCache.set(
      cacheKeys.metadata("docker", `${repository}:${tag}`),
      asRecord(metadata),
      CACHE_TTLS.metadata
    );
  }

  private cachePythonMetadata(packageName: string, metadata: PythonPackageMetadata) {
    return this.metadataCache.set(
      cacheKeys.metadata("pypi", packageName),
      asRecord(metadata),
      CACHE_TTLS.metadata
    );
  }

  private scheduleNpmAnalysis(
    artifactId: string,
    packageName: string,
    version: string | undefined,
    latest: string
  ) {
    logJobEnqueued("npm", packageName, version ?? latest);
    if (!this.scheduler) return Promise.resolve(false);
    return this.scheduler.enqueue("analyze-artifact", {
      artifactId,
      packageName,
      version: version ?? latest
    }).then(() => true);
  }

  private scheduleDockerAnalysis(
    artifactId: string,
    repository: string,
    tag: string,
    metadata: DockerImageMetadata
  ) {
    logJobEnqueued("docker", repository, metadata.digest);
    if (!this.scheduler) return Promise.resolve(false);
    return this.scheduler.enqueue("analyze-artifact", dockerAnalyzePayload(artifactId, repository, tag, metadata))
      .then(() => true);
  }

  private schedulePythonAnalysis(
    artifactId: string,
    packageName: string,
    version: string,
    metadata: Record<string, unknown>
  ) {
    const summary = readPythonSummary(metadata);
    logJobEnqueued("python", packageName, version);
    if (!this.scheduler) return Promise.resolve(false);
    return this.scheduler.enqueue("analyze-artifact", {
      artifactId,
      ecosystem: "python",
      packageName,
      name: packageName,
      version,
      pythonVersion: summary?.runtime,
      platform: summary?.platform
    }).then(() => true);
  }
}

const npmRefreshResult = (
  artifactId: string,
  requestedReference: string | undefined,
  resolvedReference: string,
  analysisEnqueued: boolean
) => toRefreshArtifactMetadataResultDto({
  artifactId,
  ecosystem: "npm",
  requestedReference: requestedReference ?? "latest",
  resolvedReference,
  analysisEnqueued
});

const pythonRefreshResult = (
  artifactId: string,
  requestedReference: string,
  resolvedReference: string,
  analysisEnqueued: boolean
) => toRefreshArtifactMetadataResultDto({
  artifactId,
  ecosystem: "python",
  requestedReference,
  resolvedReference,
  analysisEnqueued
});

const dockerRefreshResult = (
  artifactId: string,
  requestedReference: string,
  resolvedReference: string,
  analysisEnqueued: boolean
) => toRefreshArtifactMetadataResultDto({
  artifactId,
  ecosystem: "docker",
  requestedReference,
  resolvedReference,
  analysisEnqueued
});

const readRequestedTag = (metadata: Record<string, unknown>) =>
  (metadata.docker as { requestedTag?: string } | undefined)?.requestedTag;

const readPythonSummary = (metadata: Record<string, unknown>) =>
  (metadata.python as { runtime?: string; platform?: string } | undefined);

const toDockerArtifact = (artifact: {
  id: string;
  catalogKey: string;
  identifier: { name: string; tag?: string; digest?: string; type: string };
  metadata: Record<string, unknown>;
}) => ({
  ...artifact,
  identifier: { ...artifact.identifier, type: "docker" as const }
});

const persistedDockerMetadata = (
  artifact: {
    id: string;
    catalogKey: string;
    identifier: { name: string; type: "docker"; tag?: string; digest?: string };
    metadata: Record<string, unknown>;
  },
  metadata: DockerImageMetadata,
  tag: string
) => ({
  id: artifact.id,
  catalogKey: artifact.catalogKey,
  identifier: { ...artifact.identifier, tag, digest: metadata.digest },
  metadata: {
    ...artifact.metadata,
    docker: dockerMetadataPayload(tag, metadata)
  }
});

const dockerMetadataPayload = (tag: string, metadata: DockerImageMetadata) => ({
  requestedTag: tag,
  resolvedDigest: metadata.digest,
  mediaType: metadata.mediaType ?? null,
  manifestKind: metadata.manifestKind ?? "unknown",
  manifestCount: metadata.manifestCount ?? null,
  platformCount: metadata.platformCount ?? null,
  lastResolvedAt: new Date().toISOString()
});

const latestVersion = (metadata: PythonPackageMetadata) =>
  metadata.versions.at(-1) ?? "latest";

const resolvePythonRefreshTarget = (
  artifact: { identifier: { version?: string } },
  metadata: PythonPackageMetadata
) => {
  const version = artifact.identifier.version ?? latestVersion(metadata);
  return { version, files: selectPythonFiles(metadata, version) };
};

const selectPythonFiles = (
  metadata: PythonPackageMetadata,
  version: string
) => metadata.files.filter((file) => (file.version ?? version) === version);

const toArtifactFiles = (files: PythonPackageMetadata["files"]) =>
  files.map((file) => ({
    name: file.name,
    version: file.version,
    kind: file.kind,
    platform: file.platform,
    requiresPython: file.requiresPython,
    yanked: file.yanked
  }));

const buildPythonSummary = (
  version: string,
  files: PythonPackageMetadata["files"],
  metadata: Record<string, unknown>
) => ({
  ...(metadata.python as Record<string, unknown> | undefined),
  selectedFile: files[0]?.name ?? null,
  selectedKind: files.find((file) => file.kind === "wheel")?.kind ?? files[0]?.kind ?? null,
  runtime: readPythonSummary(metadata)?.runtime ?? null,
  platform: readPythonSummary(metadata)?.platform ?? null,
  selectedRequiresPython: files[0]?.requiresPython ?? null,
  yankedFiles: files.filter((file) => file.yanked).length,
  refreshedVersion: version
});

const pythonIdentifier = (name: string, version: string) => ({
  type: "python" as const,
  name,
  version
});

const pythonMetadataPayload = (
  current: Record<string, unknown>,
  metadata: PythonPackageMetadata,
  version: string,
  files: PythonPackageMetadata["files"]
) => ({
  ...current,
  ecosystem: "python",
  availableVersions: metadata.versions,
  latestAnalysisSummary: current.latestAnalysisSummary ?? null,
  python: buildPythonSummary(version, files, current)
});

const dockerAnalyzePayload = (
  artifactId: string,
  repository: string,
  tag: string,
  metadata: DockerImageMetadata
) => ({
  artifactId,
  ecosystem: "docker",
  repository,
  name: repository,
  tag,
  digest: metadata.digest,
  mediaType: metadata.mediaType,
  manifestKind: metadata.manifestKind,
  manifestCount: metadata.manifestCount,
  platformCount: metadata.platformCount
});

const logMetadataRefresh = (artifactId: string, ecosystem: string, name: string) => {
  console.info(JSON.stringify({ scope: "metadata", event: "metadata.refresh", artifactId, ecosystem, name }));
};

const logJobEnqueued = (ecosystem: string, name: string, reference: string) => {
  console.info(JSON.stringify({ scope: "worker", event: "job.enqueued", ecosystem, name, reference }));
};
