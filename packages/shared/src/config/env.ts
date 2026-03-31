import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(8).default("change-me"),
  AUTH_MODE: z.enum(["local"]).default("local"),
  GATEKEEPER_MODE: z.enum(["observation", "warn", "enforce"]).default("observation"),
  NEXUS_URL: z.string().url().default("http://localhost:8081"),
  NEXUS_NPM_REPO: z.string().default("npm-proxy"),
  NEXUS_PYPI_REPO: z.string().default("pypi-proxy"),
  NEXUS_USERNAME: z.string().optional(),
  NEXUS_PASSWORD: z.string().optional(),
  HARBOR_URL: z.string().url().default("http://localhost:8082"),
  HARBOR_PROJECT: z.string().default("library"),
  HARBOR_USERNAME: z.string().optional(),
  HARBOR_PASSWORD: z.string().optional(),
  FEATURE_NPM_ENABLED: z.coerce.boolean().default(true),
  FEATURE_PYTHON_ENABLED: z.coerce.boolean().default(false),
  FEATURE_DOCKER_ENABLED: z.coerce.boolean().default(false),
  CACHE_TTL_METADATA: z.coerce.number().default(600),
  CACHE_TTL_DECISION: z.coerce.number().default(86400),
  CACHE_TTL_RESOLUTION: z.coerce.number().default(1800),
  TRIVY_ENABLED: z.coerce.boolean().default(true),
  TRIVY_TIMEOUT_SECONDS: z.coerce.number().default(30),
  TRIVY_BINARY_PATH: z.string().default("trivy"),
  TRIVY_SEVERITIES: z.string().default("CRITICAL,HIGH,MEDIUM")
});

export type AppEnv = z.infer<typeof envSchema>;

export const loadEnv = (input: NodeJS.ProcessEnv = process.env): AppEnv =>
  envSchema.parse(input);
