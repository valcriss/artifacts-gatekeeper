import type { FastifyInstance } from "fastify";
import type { ApiDependencies } from "../types.js";
import { readArtifactIdParam } from "./route-parsers.js";
import { ensureFeatureEnabled, parse } from "./route-helpers.js";
import { analyzeSchema, artifactsQuerySchema } from "./route-schemas.js";
import { readCurrentMode, type RouteUseCases } from "./route-use-cases.js";
import { registerResolveRoutes } from "./resolve-routes.js";

export const registerArtifactRoutes = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  registerArtifactsListRoute(app, useCases);
  registerArtifactDetailsRoute(app, useCases);
  registerAnalyzeRoute(app, deps, useCases);
  registerResolveRoutes(app, deps, useCases);
};

const registerArtifactsListRoute = (app: FastifyInstance, useCases: RouteUseCases) => {
  app.get("/api/artifacts", async (request) =>
    useCases.searchArtifacts.execute(parse(artifactsQuerySchema, request.query))
  );
};

const registerArtifactDetailsRoute = (app: FastifyInstance, useCases: RouteUseCases) => {
  app.get("/api/artifacts/:id", async (request, reply) => {
    const details = await useCases.getArtifactDetails.execute(readArtifactIdParam(request));
    if (!details) return reply.code(404).send({ message: "Artifact not found" });
    return details;
  });
};

const registerAnalyzeRoute = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.post("/api/artifacts/analyze", async (request) => {
    ensureFeatureEnabled(deps.features.npm, "npm");
    const body = parse(analyzeSchema, request.body);
    return useCases.analyzeArtifact.execute(
      { type: "npm", name: body.name, version: body.version },
      await readCurrentMode(deps)
    );
  });
};
