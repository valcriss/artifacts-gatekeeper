import {
  RedisCachePort,
  RedisJsonStore,
  getRedisClient,
  LocalAuthService,
  HarborDockerRegistryAdapter,
  NexusNpmRegistryAdapter,
  NexusPythonRegistryAdapter,
  PrismaAnalysisResultRepository,
  PrismaArtifactFileRepository,
  PrismaApprovalRequestRepository,
  PrismaArtifactRepository,
  PrismaAuditLogRepository,
  PrismaDecisionRepository,
  PrismaOverrideDecisionRepository,
  PrismaPlatformConfigRepository,
  PrismaScoringConfigRepository,
  JobScheduler,
  getPrismaClient
} from "@gatekeeper/infrastructure";
import { loadEnv } from "@gatekeeper/shared";
import { buildApp } from "./app.js";
import { access } from "node:fs/promises";

const createCaches = (store: RedisJsonStore) => ({
  metadataCache: new RedisCachePort(store),
  decisionCache: new RedisCachePort(store),
  resolutionCache: new RedisCachePort(store)
});

const createRepositories = (prisma: ReturnType<typeof getPrismaClient>) => ({
  artifacts: new PrismaArtifactRepository(prisma),
  artifactFiles: new PrismaArtifactFileRepository(prisma),
  decisions: new PrismaDecisionRepository(prisma),
  requests: new PrismaApprovalRequestRepository(prisma),
  analyses: new PrismaAnalysisResultRepository(prisma),
  overrides: new PrismaOverrideDecisionRepository(prisma),
  platformConfigs: new PrismaPlatformConfigRepository(prisma),
  scoringConfigs: new PrismaScoringConfigRepository(prisma),
  auditLogs: new PrismaAuditLogRepository(prisma)
});

export const createServer = async () => {
  const env = loadEnv();
  const prisma = getPrismaClient();
  const redis = getRedisClient(env.REDIS_URL);
  const store = new RedisJsonStore(redis);
  return buildApp(serverDependencies(env, prisma, redis, store));
};

const serverDependencies = (
  env: ReturnType<typeof loadEnv>,
  prisma: ReturnType<typeof getPrismaClient>,
  redis: ReturnType<typeof getRedisClient>,
  store: RedisJsonStore
) => ({
  ...createRepositories(prisma),
  ...createCaches(store),
  npmRegistry: createNpmRegistry(env),
  pythonRegistry: new NexusPythonRegistryAdapter(env.NEXUS_URL, env.NEXUS_PYPI_REPO),
  dockerRegistry: createDockerRegistry(env),
  scheduler: new JobScheduler(env.REDIS_URL),
  authService: new LocalAuthService(prisma),
  sessionTokens: {
    sign: async (user: { email: string; role: "guest" | "admin" }) => user as never
  },
  health: healthDependencies(env, prisma, redis),
  mode: env.GATEKEEPER_MODE,
  features: featureFlags(env)
});

const featureFlags = (env: ReturnType<typeof loadEnv>) => ({
  npm: env.FEATURE_NPM_ENABLED,
  python: env.FEATURE_PYTHON_ENABLED,
  docker: env.FEATURE_DOCKER_ENABLED
});

const createNpmRegistry = (env: ReturnType<typeof loadEnv>) =>
  new NexusNpmRegistryAdapter(env.NEXUS_URL, env.NEXUS_NPM_REPO, {
    username: env.NEXUS_USERNAME,
    password: env.NEXUS_PASSWORD
  });

const createDockerRegistry = (env: ReturnType<typeof loadEnv>) =>
  new HarborDockerRegistryAdapter(env.HARBOR_URL, {
    username: env.HARBOR_USERNAME,
    password: env.HARBOR_PASSWORD
  });

const healthDependencies = (
  env: ReturnType<typeof loadEnv>,
  prisma: ReturnType<typeof getPrismaClient>,
  redis: ReturnType<typeof getRedisClient>
) => ({
  database: async () => {
    await prisma.$queryRawUnsafe("SELECT 1");
    return true;
  },
  redis: async () => (await redis.ping()) === "PONG",
  scheduler: async () => redis.status === "ready",
  trivy: async () => readTrivyStatus(env)
});

const readTrivyStatus = async (env: ReturnType<typeof loadEnv>) => {
  if (!env.TRIVY_ENABLED) return "disabled" as const;
  try {
    await access(env.TRIVY_BINARY_PATH);
    return "enabled" as const;
  } catch {
    return "unavailable" as const;
  }
};
