import type { FastifyInstance, FastifyRequest } from "fastify";
import { ListMyApprovalRequestsUseCase } from "@gatekeeper/application";
import type { ApiDependencies } from "../types.js";
import {
  buildApprovalRequestInput,
  currentUser,
  ensureArtifactFeatureEnabled,
  parse,
  requireAdmin
} from "./route-helpers.js";
import { createRequestSchema } from "./route-schemas.js";
import type { RouteUseCases } from "./route-use-cases.js";

const listMyRequests = (deps: ApiDependencies, request: FastifyRequest) =>
  new ListMyApprovalRequestsUseCase(
    deps.requests,
    deps.artifacts,
    currentUser(request)
  ).execute();

export const registerRequestRoutes = (
  app: FastifyInstance,
  deps: ApiDependencies,
  useCases: RouteUseCases
) => {
  app.post("/api/requests", async (request) => {
    await app.authenticate(request);
    const body = parse(createRequestSchema, request.body);
    await ensureArtifactFeatureEnabled(deps, body.artifactId);
    return useCases.createApproval.execute(buildApprovalRequestInput(request, body));
  });

  app.get("/api/requests", async (request, reply) => {
    await requireAdmin(app, request, reply);
    return useCases.listApprovals.execute();
  });

  app.get("/api/requests/mine", async (request) => {
    await app.authenticate(request);
    return listMyRequests(deps, request);
  });
};
