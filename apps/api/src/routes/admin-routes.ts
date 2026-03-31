import type { FastifyInstance } from "fastify";
import {
  ApproveArtifactUseCase,
  BlockArtifactUseCase,
  GetScoringConfigUseCase,
  OverrideArtifactDecisionUseCase,
  ReviewApprovalRequestUseCase,
  UpdatePlatformModeUseCase
} from "@gatekeeper/application";
import type { ApiDependencies } from "../types.js";
import { readArtifactIdParam } from "./route-parsers.js";
import {
  currentUser,
  ensureArtifactFeatureEnabled,
  parse,
  readRequestIdParam,
  requireAdmin
} from "./route-helpers.js";
import { overrideSchema, platformModeSchema, reviewRequestSchema, scoringSchema } from "./route-schemas.js";
import {
  createCacheInvalidator,
  createMetadataRefreshUseCase,
  createUpdateScoringUseCase
} from "./route-use-cases.js";

export const registerAdminRoutes = (app: FastifyInstance, deps: ApiDependencies) => {
  registerScoringAdminRoutes(app, deps);
  registerPlatformAdminRoute(app, deps);
  registerArtifactAdminRoutes(app, deps);
  registerRequestAdminRoutes(app, deps);
};

const registerScoringAdminRoutes = (app: FastifyInstance, deps: ApiDependencies) => {
  app.get("/api/admin/scoring", async (request, reply) => {
    await requireAdmin(app, request, reply);
    return new GetScoringConfigUseCase(deps.scoringConfigs, deps.artifacts).execute();
  });

  app.put("/api/admin/scoring", async (request, reply) => {
    await requireAdmin(app, request, reply);
    return createUpdateScoringUseCase(deps, request).execute(parse(scoringSchema, request.body));
  });
};

const registerPlatformAdminRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.put("/api/admin/platform", async (request, reply) => {
    await requireAdmin(app, request, reply);
    return new UpdatePlatformModeUseCase(
      deps.platformConfigs,
      currentUser(request),
      deps.auditLogs,
      { features: deps.features }
    ).execute(parse(platformModeSchema, request.body).mode);
  });
};

const registerArtifactAdminRoutes = (app: FastifyInstance, deps: ApiDependencies) => {
  registerRefreshMetadataRoute(app, deps);
  registerApproveRoute(app, deps);
  registerBlockRoute(app, deps);
  registerOverrideRoute(app, deps);
};

const registerRefreshMetadataRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.post("/api/admin/artifacts/:id/refresh-metadata", async (request, reply) => {
    await requireAdmin(app, request, reply);
    const artifactId = readArtifactIdParam(request);
    await ensureArtifactFeatureEnabled(deps, artifactId);
    return createMetadataRefreshUseCase(deps).execute(artifactId);
  });
};

const registerApproveRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.post("/api/admin/artifacts/:id/approve", async (request, reply) => {
    await requireAdmin(app, request, reply);
    const artifactId = readArtifactIdParam(request);
    await ensureArtifactFeatureEnabled(deps, artifactId);
    return new ApproveArtifactUseCase(
      deps.decisions,
      currentUser(request),
      deps.auditLogs,
      deps.overrides,
      createCacheInvalidator(deps)
    ).execute(artifactId);
  });
};

const registerBlockRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.post("/api/admin/artifacts/:id/block", async (request, reply) => {
    await requireAdmin(app, request, reply);
    const artifactId = readArtifactIdParam(request);
    await ensureArtifactFeatureEnabled(deps, artifactId);
    return new BlockArtifactUseCase(
      deps.decisions,
      currentUser(request),
      deps.auditLogs,
      deps.overrides,
      createCacheInvalidator(deps)
    ).execute(artifactId);
  });
};

const registerOverrideRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.post("/api/admin/artifacts/:id/override", async (request, reply) => {
    await requireAdmin(app, request, reply);
    const artifactId = readArtifactIdParam(request);
    await ensureArtifactFeatureEnabled(deps, artifactId);
    return new OverrideArtifactDecisionUseCase(
      deps.decisions,
      currentUser(request),
      deps.auditLogs,
      deps.overrides,
      createCacheInvalidator(deps)
    ).execute({
      artifactId,
      ...parse(overrideSchema, request.body)
    });
  });
};

const registerRequestAdminRoutes = (app: FastifyInstance, deps: ApiDependencies) => {
  app.post("/api/admin/requests/:id/review", async (request, reply) => {
    await requireAdmin(app, request, reply);
    return new ReviewApprovalRequestUseCase(
      deps.requests,
      deps.artifacts,
      deps.decisions,
      currentUser(request),
      deps.auditLogs,
      deps.overrides,
      createCacheInvalidator(deps)
    ).execute({
      requestId: readRequestIdParam(request),
      ...parse(reviewRequestSchema, request.body)
    });
  });
};
