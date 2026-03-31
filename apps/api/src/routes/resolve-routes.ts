import type { FastifyInstance } from "fastify";
import type { ApiDependencies } from "../types.js";
import {
  readDockerResolveParams,
  readNestedDockerResolveParams,
  readNpmResolveParams,
  readPythonResolveParams
} from "./route-parsers.js";
import { ensureFeatureEnabled, parse } from "./route-helpers.js";
import { dockerResolveQuerySchema, pythonResolveQuerySchema } from "./route-schemas.js";
import { readCurrentMode, type RouteUseCases } from "./route-use-cases.js";

export const registerResolveRoutes = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  registerNpmResolveRoute(app, deps, useCases);
  registerPythonResolveRoute(app, deps, useCases);
  registerDockerResolveRoute(app, deps, useCases);
};

const registerNpmResolveRoute = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.get("/api/resolve/npm/:name", async (request) => {
    ensureFeatureEnabled(deps.features.npm, "npm");
    const params = readNpmResolveParams(request);
    const query = request.query as { range?: string };
    return useCases.resolveNpm.execute({
      packageName: params.name,
      requestedRange: query.range,
      mode: await readCurrentMode(deps)
    });
  });
};

const registerPythonResolveRoute = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.get("/api/resolve/python/:name/:version", async (request) => {
    ensureFeatureEnabled(deps.features.python, "python");
    const params = readPythonResolveParams(request);
    const query = parse(pythonResolveQuerySchema, request.query);
    return useCases.resolvePython.execute({
      packageName: params.name,
      version: params.version,
      pythonVersion: query.pythonVersion,
      platform: query.platform,
      allowSourceDistributions: query.allowSourceDistributions,
      mode: await readCurrentMode(deps)
    });
  });
};

const registerDockerResolveRoute = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  registerFlatDockerResolveRoute(app, deps, useCases);
  registerNestedDockerResolveRoute(app, deps, useCases);
};

const registerFlatDockerResolveRoute = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.get("/api/resolve/docker/:repository/:tag", async (request) => {
    ensureFeatureEnabled(deps.features.docker, "docker");
    const params = readDockerResolveParams(request);
    return useCases.resolveDocker.execute({
      repository: params.repository,
      tag: params.tag,
      mode: await readCurrentMode(deps)
    });
  });
};

const registerNestedDockerResolveRoute = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.get("/api/resolve/docker/*", async (request) => {
    ensureFeatureEnabled(deps.features.docker, "docker");
    return useCases.resolveDocker.execute({
      repository: String(readNestedDockerResolveParams(request)["*"]),
      tag: parse(dockerResolveQuerySchema, request.query).tag,
      mode: await readCurrentMode(deps)
    });
  });
};
