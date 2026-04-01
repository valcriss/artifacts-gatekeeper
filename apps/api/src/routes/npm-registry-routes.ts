import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ApiDependencies } from "../types.js";
import { ensureFeatureEnabled } from "./route-helpers.js";
import { readCurrentMode, type RouteUseCases } from "./route-use-cases.js";

export const registerNpmRegistryRoutes = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.get("/npm/:packageName", buildPackumentHandler(deps, useCases));
  app.get("/npm/@:scope/:packageName", buildScopedPackumentHandler(deps, useCases));
  app.get("/npm/:packageName/:requestedRange", buildManifestHandler(deps, useCases));
  app.get("/npm/@:scope/:packageName/:requestedRange", buildScopedManifestHandler(deps, useCases));
  app.get("/npm/:packageName/-/:tarballName", buildTarballHandler(deps, useCases));
  app.get("/npm/@:scope/:packageName/-/:tarballName", buildScopedTarballHandler(deps, useCases));
};

const buildPackumentHandler = (
  deps: ApiDependencies,
  useCases: RouteUseCases
) => async (
  request: FastifyRequest<{ Params: { packageName: string } }>
) => {
  ensureFeatureEnabled(deps.features.npm, "npm");
  return useCases.getNpmPackument.execute({
    packageName: request.params.packageName,
    registryBaseUrl: registryBaseUrl(request),
    mode: await readCurrentMode(deps)
  });
};

const buildScopedPackumentHandler = (
  deps: ApiDependencies,
  useCases: RouteUseCases
) => async (
  request: FastifyRequest<{ Params: { scope: string; packageName: string } }>
) => {
  ensureFeatureEnabled(deps.features.npm, "npm");
  return useCases.getNpmPackument.execute({
    packageName: scopedPackageName(request.params.scope, request.params.packageName),
    registryBaseUrl: registryBaseUrl(request),
    mode: await readCurrentMode(deps)
  });
};

const buildManifestHandler = (
  deps: ApiDependencies,
  useCases: RouteUseCases
) => async (
  request: FastifyRequest<{ Params: { packageName: string; requestedRange: string } }>,
  reply: FastifyReply
) => serveManifest(
  deps,
  useCases,
  reply,
  request.params.packageName,
  request.params.requestedRange,
  registryBaseUrl(request)
);

const buildScopedManifestHandler = (
  deps: ApiDependencies,
  useCases: RouteUseCases
) => async (
  request: FastifyRequest<{ Params: { scope: string; packageName: string; requestedRange: string } }>,
  reply: FastifyReply
) => serveManifest(
  deps,
  useCases,
  reply,
  scopedPackageName(request.params.scope, request.params.packageName),
  request.params.requestedRange,
  registryBaseUrl(request)
);

const buildTarballHandler = (
  deps: ApiDependencies,
  useCases: RouteUseCases
) => async (
  request: FastifyRequest<{ Params: { packageName: string; tarballName: string } }>,
  reply: FastifyReply
) => {
  ensureFeatureEnabled(deps.features.npm, "npm");
  const version = readTarballVersion(request);
  if (!version) return notFound(reply);

  const result = await useCases.downloadNpmTarball.execute({
    packageName: request.params.packageName,
    version,
    mode: await readCurrentMode(deps)
  });

  if (result.kind === "missing") return notFound(reply);
  if (result.kind === "blocked") return blocked(reply, result);

  return sendTarball(reply, request.params.tarballName, result.artifact.content);
};

const buildScopedTarballHandler = (
  deps: ApiDependencies,
  useCases: RouteUseCases
) => async (
  request: FastifyRequest<{ Params: { scope: string; packageName: string; tarballName: string } }>,
  reply: FastifyReply
) => {
  ensureFeatureEnabled(deps.features.npm, "npm");
  const packageName = scopedPackageName(request.params.scope, request.params.packageName);
  const version = parseVersionFromTarballName(packageName, request.params.tarballName);
  if (!version) return notFound(reply);

  const result = await useCases.downloadNpmTarball.execute({
    packageName,
    version,
    mode: await readCurrentMode(deps)
  });

  if (result.kind === "missing") return notFound(reply);
  if (result.kind === "blocked") return blocked(reply, result);
  return sendTarball(reply, request.params.tarballName, result.artifact.content);
};

const registryBaseUrl = (
  request: FastifyRequest<{ Params: { packageName: string } }>
) => `${request.protocol}://${request.headers.host ?? "127.0.0.1"}`;

const parseVersionFromTarballName = (packageName: string, tarballName: string) => {
  const prefix = `${packageName.split("/").at(-1) ?? packageName}-`;
  const suffix = ".tgz";
  if (!tarballName.startsWith(prefix) || !tarballName.endsWith(suffix)) return null;
  return tarballName.slice(prefix.length, -suffix.length);
};

const scopedPackageName = (scope: string, packageName: string) => `@${scope}/${packageName}`;

const readTarballVersion = (
  request: FastifyRequest<{ Params: { packageName: string; tarballName: string } }>
) => parseVersionFromTarballName(request.params.packageName, request.params.tarballName);

const sendTarball = (
  reply: FastifyReply,
  tarballName: string,
  content: Uint8Array
) => {
  reply.header("content-type", "application/octet-stream");
  reply.header("content-disposition", `attachment; filename="${tarballName}"`);
  return reply.send(Buffer.from(content));
};

const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ message: "Tarball not found" });

const blocked = (
  reply: FastifyReply,
  result: {
    artifactId: string | null;
    packageName: string;
    version: string;
    decision: {
      effectiveStatus: string;
      score: number;
      reasons: unknown[];
    };
  }
) => reply.code(403).send(blockedPayload(result));

const blockedPayload = (result: {
  artifactId: string | null;
  packageName: string;
  version: string;
  decision: {
    effectiveStatus: string;
    score: number;
    reasons: unknown[];
  };
}) => ({
  blocked: true,
  artifactId: result.artifactId,
  packageName: result.packageName,
  version: result.version,
  status: result.decision.effectiveStatus,
  score: result.decision.score,
  reasons: result.decision.reasons,
  message: `${result.packageName}@${result.version} is blocked by Gatekeeper`
});

const serveManifest = async (
  deps: ApiDependencies,
  useCases: RouteUseCases,
  reply: FastifyReply,
  packageName: string,
  requestedRange: string,
  baseUrl: string
) => {
  ensureFeatureEnabled(deps.features.npm, "npm");
  const result = await readManifestResult(deps, useCases, packageName, requestedRange, baseUrl);
  if (result.kind === "missing") return manifestNotFound(reply);
  if (result.kind === "blocked") return blockedManifest(reply, result);
  return reply.send(result.manifest);
};

const readManifestResult = async (
  deps: ApiDependencies,
  useCases: RouteUseCases,
  packageName: string,
  requestedRange: string,
  baseUrl: string
) => useCases.getNpmManifest.execute({
  packageName,
  requestedRange,
  registryBaseUrl: baseUrl,
  mode: await readCurrentMode(deps)
});

const manifestNotFound = (reply: FastifyReply) =>
  reply.code(404).send({ message: "Package version not found" });

const blockedManifest = (
  reply: FastifyReply,
  result: {
    artifactId: string | null;
    packageName: string;
    requestedRange: string;
    decision: {
      effectiveStatus: string;
      score: number;
      reasons: unknown[];
    };
  }
) => reply.code(403).send(blockedManifestPayload(result));

const blockedManifestPayload = (result: {
  artifactId: string | null;
  packageName: string;
  requestedRange: string;
  decision: {
    effectiveStatus: string;
    score: number;
    reasons: unknown[];
  };
}) => ({
  blocked: true,
  artifactId: result.artifactId,
  packageName: result.packageName,
  requestedRange: result.requestedRange,
  status: result.decision.effectiveStatus,
  score: result.decision.score,
  reasons: result.decision.reasons,
  message: `${result.packageName}@${result.requestedRange} is blocked by Gatekeeper`
});
