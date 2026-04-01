import type { FastifyInstance } from "fastify";
import type { ApiDependencies } from "../types.js";
import { registerAdminRoutes } from "./admin-routes.js";
import { registerArtifactRoutes } from "./artifact-routes.js";
import { registerDashboardRoutes } from "./dashboard-routes.js";
import { registerHealthPlatformAuthRoutes } from "./health-platform-auth-routes.js";
import { registerNpmRegistryRoutes } from "./npm-registry-routes.js";
import { registerRequestRoutes } from "./request-routes.js";
import { createRouteUseCases } from "./route-use-cases.js";

export const registerRoutes = async (app: FastifyInstance, deps: ApiDependencies) => {
  const useCases = createRouteUseCases(deps);
  registerHealthPlatformAuthRoutes(app, deps);
  registerArtifactRoutes(app, deps, useCases);
  registerNpmRegistryRoutes(app, deps, useCases);
  registerRequestRoutes(app, deps, useCases);
  registerDashboardRoutes(app, useCases);
  registerAdminRoutes(app, deps);
};
