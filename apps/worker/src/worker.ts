import { Redis } from "ioredis";
import { Worker } from "bullmq";
import {
  AnalyzeDockerArtifactUseCase,
  cacheKeys,
  type OciManifestKind,
  RefreshArtifactMetadataUseCase,
  ResolveAndDecideNpmArtifactUseCase,
  ResolveDockerArtifactUseCase,
  ResolvePythonArtifactUseCase
} from "@gatekeeper/application";
import {
  HarborDockerRegistryAdapter,
  HeuristicAnalysisAdapter,
  JobScheduler,
  NexusNpmRegistryAdapter,
  NexusPythonRegistryAdapter,
  PrismaAnalysisResultRepository,
  PrismaArtifactFileRepository,
  PrismaArtifactRepository,
  PrismaDecisionRepository,
  PrismaPlatformConfigRepository,
  PrismaScoringConfigRepository,
  RedisCachePort,
  RedisJsonStore,
  RedisLockPort,
  TrivyDockerAnalysisAdapter,
  getPrismaClient
} from "@gatekeeper/infrastructure";
import { loadEnv } from "@gatekeeper/shared";

const env = loadEnv();
const prisma = getPrismaClient();
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const store = new RedisJsonStore(redis);
const locks = new RedisLockPort(redis);
const caches = {
  metadata: new RedisCachePort(store),
  decision: new RedisCachePort(store),
  resolution: new RedisCachePort(store)
};
const artifacts = new PrismaArtifactRepository(prisma);
const decisions = new PrismaDecisionRepository(prisma);
const analyses = new PrismaAnalysisResultRepository(prisma);
const artifactFiles = new PrismaArtifactFileRepository(prisma);
const platformConfigs = new PrismaPlatformConfigRepository(prisma);
const scoringConfigs = new PrismaScoringConfigRepository(prisma);
const npmRegistry = new NexusNpmRegistryAdapter(env.NEXUS_URL, env.NEXUS_NPM_REPO, {
  username: env.NEXUS_USERNAME,
  password: env.NEXUS_PASSWORD
});
const pythonRegistry = new NexusPythonRegistryAdapter(env.NEXUS_URL, env.NEXUS_PYPI_REPO);
const dockerRegistry = new HarborDockerRegistryAdapter(env.HARBOR_URL, {
  username: env.HARBOR_USERNAME,
  password: env.HARBOR_PASSWORD
});
const scheduler = new JobScheduler(env.REDIS_URL);
const analyzer = new HeuristicAnalysisAdapter(npmRegistry, {
  enabled: env.TRIVY_ENABLED,
  timeoutMs: env.TRIVY_TIMEOUT_SECONDS * 1000,
  binaryPath: env.TRIVY_BINARY_PATH,
  severities: env.TRIVY_SEVERITIES.split(",")
});
const dockerAnalyzer = new TrivyDockerAnalysisAdapter(env.HARBOR_URL, {
  enabled: env.TRIVY_ENABLED,
  timeoutMs: env.TRIVY_TIMEOUT_SECONDS * 1000,
  binaryPath: env.TRIVY_BINARY_PATH,
  severities: env.TRIVY_SEVERITIES.split(","),
  username: env.HARBOR_USERNAME,
  password: env.HARBOR_PASSWORD
});

const analyzeArtifact = () =>
  new ResolveAndDecideNpmArtifactUseCase(
    artifacts,
    decisions,
    scoringConfigs,
    analyzer,
    analyses,
    npmRegistry,
    caches
  );

const refreshMetadata = () =>
  new RefreshArtifactMetadataUseCase(
    artifacts,
    artifactFiles,
    npmRegistry,
    pythonRegistry,
    dockerRegistry,
    caches.metadata,
    caches.decision,
    caches.resolution,
    scheduler
  );

const resolvePython = () =>
  new ResolvePythonArtifactUseCase(
    artifacts,
    artifactFiles,
    decisions,
    scoringConfigs,
    analyses,
    pythonRegistry,
    caches
  );

const resolveDocker = () =>
  new ResolveDockerArtifactUseCase(
    artifacts,
    decisions,
    scoringConfigs,
    analyses,
    dockerRegistry,
    caches,
    scheduler
  );

const analyzeDockerArtifact = () =>
  new AnalyzeDockerArtifactUseCase(
    artifacts,
    decisions,
    scoringConfigs,
    analyses,
    dockerAnalyzer,
    caches
  );

const startWorker = () =>
  new Worker("gatekeeper-jobs", processJob, { connection: redis });

const processJob = async (job: { name: string; data: Record<string, unknown> }) => {
  logJob("job.start", job);
  await runJob(job);
  logJob("job.end", job);
};

const runJob = async (job: { name: string; data: Record<string, unknown> }) => {
  if (job.name === "analyze-artifact") return handleAnalyze(job.data);
  if (job.name === "refresh-metadata") return handleRefresh(job.data);
  if (job.name === "rescore-artifact") return handleRescore();
  if (job.name === "prewarm-package") return handlePrewarm(job.data);
};

const handleAnalyze = async (data: Record<string, unknown>) => {
  const ecosystem = asString(data.ecosystem) ?? "npm";
  if (ecosystem === "python") return analyzePython(data);
  if (ecosystem === "docker") return analyzeDocker(data);
  return analyzeNpm(data);
};

const analyzeNpm = async (data: Record<string, unknown>) => {
  const packageName = asString(data.name) ?? asString(data.packageName);
  const version = asString(data.version);
  if (!packageName || !version) return;
  if (!env.FEATURE_NPM_ENABLED) return;
  const mode = await currentMode();
  await analyzeArtifact().execute({
    packageName,
    requestedRange: version,
    mode,
    eagerAnalysis: true
  });
};

const analyzePython = async (data: Record<string, unknown>) => {
  const packageName = asString(data.name) ?? asString(data.packageName);
  const version = asString(data.version);
  if (!packageName || !version) return;
  if (!env.FEATURE_PYTHON_ENABLED) return;
  const mode = await currentMode();
  await resolvePython().execute({
    packageName,
    version,
    pythonVersion: asString(data.pythonVersion),
    platform: asString(data.platform),
    allowSourceDistributions: asBoolean(data.allowSourceDistributions),
    mode
  });
};

const analyzeDocker = async (data: Record<string, unknown>) => {
  const repository = asString(data.name) ?? asString(data.repository);
  const tag = asString(data.tag) ?? asString(data.version);
  const digest = asString(data.digest);
  if (!repository || !tag) return;
  if (!env.FEATURE_DOCKER_ENABLED) return;
  const mode = await currentMode();
  if (!digest) {
    await resolveDocker().execute({ repository, tag, mode });
    return;
  }
  const payload = buildDockerAnalyzeInput(data, repository, tag, digest, mode);
  await withDockerLock(repository, digest, () => analyzeDockerArtifact().execute(payload));
};

const handleRefresh = async (data: Record<string, unknown>) => {
  const artifactId = asString(data.artifactId);
  if (!artifactId) return;
  console.info(JSON.stringify({ scope: "metadata", event: "metadata.refresh", artifactId }));
  await refreshMetadata().execute(artifactId);
};

const handleRescore = async () => {
  await requeueArtifacts("npm");
  await requeueArtifacts("python");
  await requeueArtifacts("docker");
};

const handlePrewarm = async (data: Record<string, unknown>) => {
  const ecosystem = asString(data.ecosystem) ?? "npm";
  if (ecosystem === "python") return analyzePython(data);
  if (ecosystem === "docker") return analyzeDocker(data);
  const packageName = asString(data.name) ?? asString(data.packageName);
  if (!packageName) return;
  if (!env.FEATURE_NPM_ENABLED) return;
  await analyzeArtifact().execute({
    packageName,
    mode: await currentMode(),
    eagerAnalysis: true
  });
};

const requeueArtifacts = async (type: "npm" | "python" | "docker") => {
  const items = await artifacts.search({ type });
  for (const group of chunk(items, 20)) {
    await Promise.all(group.map((artifact) => enqueueAnalyze(artifact)));
  }
};

const enqueueAnalyze = async (artifact: {
  id: string;
  identifier: { type?: string; name: string; version?: string; tag?: string; digest?: string };
  metadata?: Record<string, unknown>;
}) => {
  const payload = toAnalyzePayload(artifact);
  const dedupeKey = buildJobKey(payload);
  const acquired = await locks.acquire(dedupeKey, 30);
  if (!acquired) return logSkippedJob(payload);
  logEnqueuedJob(payload);
  return scheduler.enqueue("analyze-artifact", payload);
};

const toAnalyzePayload = (artifact: {
  id: string;
  identifier: { type?: string; name: string; version?: string; tag?: string; digest?: string };
  metadata?: Record<string, unknown>;
}) => buildAnalyzePayload(artifact);

const logJob = (event: string, job: { name: string; data: Record<string, unknown> }) => {
  console.info(JSON.stringify({ scope: "worker", event, job: job.name, data: job.data }));
};

const asString = (value: unknown) => (typeof value === "string" ? value : undefined);
const asBoolean = (value: unknown) => (typeof value === "boolean" ? value : undefined);
const asNumber = (value: unknown) => (typeof value === "number" ? value : undefined);
const asManifestKind = (value: unknown): OciManifestKind | undefined => (
  value === "manifest" || value === "index" || value === "unknown" ? value : undefined
);

const chunk = <T>(items: T[], size: number) => {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) groups.push(items.slice(index, index + size));
  return groups;
};

const buildAnalyzePayload = (artifact: {
  id: string;
  identifier: { type?: string; name: string; version?: string; tag?: string; digest?: string };
  metadata?: Record<string, unknown>;
}) =>
  artifact.identifier.type === "docker"
    ? dockerAnalyzePayload(artifact)
    : artifact.identifier.type === "python"
      ? pythonAnalyzePayload(artifact)
      : packageAnalyzePayload(artifact);

const packageAnalyzePayload = (artifact: {
  id: string;
  identifier: { type?: string; name: string; version?: string };
}) => ({
  artifactId: artifact.id,
  ecosystem: artifact.identifier.type ?? "npm",
  name: artifact.identifier.name,
  packageName: artifact.identifier.name,
  version: artifact.identifier.version ?? "latest",
  requestedVersionOrTag: artifact.identifier.version ?? "latest",
  resolvedVersionOrDigest: artifact.identifier.version ?? "latest"
});

const pythonAnalyzePayload = (artifact: {
  id: string;
  identifier: { type?: string; name: string; version?: string };
  metadata?: Record<string, unknown>;
}) => ({
  artifactId: artifact.id,
  ecosystem: "python",
  name: artifact.identifier.name,
  packageName: artifact.identifier.name,
  version: artifact.identifier.version ?? "latest",
  requestedVersionOrTag: artifact.identifier.version ?? "latest",
  resolvedVersionOrDigest: readPythonSummary(artifact.metadata)?.selectedFile ?? artifact.identifier.version ?? "latest",
  pythonVersion: readPythonSummary(artifact.metadata)?.runtime,
  platform: readPythonSummary(artifact.metadata)?.platform,
  selectedFile: readPythonSummary(artifact.metadata)?.selectedFile
});

const dockerAnalyzePayload = (artifact: {
  id: string;
  identifier: { type?: string; name: string; tag?: string; digest?: string };
  metadata?: Record<string, unknown>;
}) => ({
  artifactId: artifact.id,
  ecosystem: "docker",
  repository: artifact.identifier.name,
  name: artifact.identifier.name,
  tag: artifact.identifier.tag ?? "latest",
  requestedVersionOrTag: artifact.identifier.tag ?? "latest",
  resolvedVersionOrDigest: artifact.identifier.digest,
  digest: artifact.identifier.digest,
  mediaType: readDockerSummary(artifact.metadata)?.mediaType,
  manifestKind: readDockerSummary(artifact.metadata)?.manifestKind,
  manifestCount: readDockerSummary(artifact.metadata)?.manifestCount,
  platformCount: readDockerSummary(artifact.metadata)?.platformCount
});

const buildDockerAnalyzeInput = (
  data: Record<string, unknown>,
  repository: string,
  tag: string,
  digest: string,
  mode: "observation" | "warn" | "enforce"
) => ({
  artifactId: asString(data.artifactId),
  repository,
  tag,
  digest,
  mediaType: asString(data.mediaType),
  manifestKind: asManifestKind(data.manifestKind),
  manifestCount: asNumber(data.manifestCount),
  platformCount: asNumber(data.platformCount),
  mode
});

const currentMode = async (): Promise<"observation" | "warn" | "enforce"> => {
  const config = await platformConfigs.get();
  const mode = config?.mode ?? env.GATEKEEPER_MODE;
  console.info(JSON.stringify({
    scope: "platform",
    event: "platform.mode.read",
    source: config ? "database" : "environment",
    mode,
    updatedBy: config?.updatedBy ?? null
  }));
  return mode;
};

const withDockerLock = async (
  repository: string,
  digest: string,
  task: () => Promise<unknown>
) => {
  const key = cacheKeys.lock("docker", repository, digest);
  const acquired = await locks.acquire(key, 60);
  if (!acquired) return logSkippedDockerJob(repository, digest);
  try {
    await task();
  } finally {
    await locks.release(key);
  }
};

const logSkippedDockerJob = (repository: string, digest: string) => {
  console.info(JSON.stringify({
    scope: "worker",
    event: "job.skipped",
    job: "analyze-artifact",
    data: { ecosystem: "docker", repository, digest }
  }));
};

const readPythonSummary = (metadata?: Record<string, unknown>) =>
  (metadata?.python as {
    runtime?: string;
    platform?: string;
    selectedFile?: string | null;
  } | undefined);

const readDockerSummary = (metadata?: Record<string, unknown>) =>
  (metadata?.docker as {
    mediaType?: string;
    manifestKind?: OciManifestKind;
    manifestCount?: number;
    platformCount?: number;
  } | undefined);

const buildJobKey = (payload: Record<string, unknown>) => {
  if (payload.ecosystem === "docker") {
    return `gk:job:docker:${String(payload.repository ?? payload.name)}:${String(payload.digest ?? payload.tag ?? "latest")}`;
  }
  if (payload.ecosystem === "python") {
    return `gk:job:pypi:${String(payload.name)}:${String(payload.version ?? "latest")}`;
  }
  return `gk:job:npm:${String(payload.name)}:${String(payload.version ?? "latest")}`;
};

const logEnqueuedJob = (payload: Record<string, unknown>) => {
  console.info(JSON.stringify({ scope: "worker", event: "job.enqueued", data: payload }));
};

const logSkippedJob = (payload: Record<string, unknown>) => {
  console.info(JSON.stringify({ scope: "worker", event: "job.skipped", data: payload }));
};

startWorker();
