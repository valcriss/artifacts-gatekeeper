import type { FastifyInstance } from "fastify";
import {
  GetCurrentSessionUseCase,
  GetHealthStatusUseCase,
  GetPlatformConfigUseCase,
  LoginUseCase
} from "@gatekeeper/application";
import type { ApiDependencies } from "../types.js";
import { parse } from "./route-helpers.js";
import { loginSchema } from "./route-schemas.js";

export const registerHealthPlatformAuthRoutes = (
  app: FastifyInstance,
  deps: ApiDependencies
) => {
  registerHealthRoute(app, deps);
  registerPlatformRoute(app, deps);
  registerLoginRoute(app, deps);
  registerSessionRoute(app);
};

const registerHealthRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.get("/health", async () => new GetHealthStatusUseCase(deps.health).execute());
};

const registerPlatformRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.get("/api/platform", async () =>
    new GetPlatformConfigUseCase(deps.platformConfigs, {
      mode: deps.mode,
      features: deps.features
    }).execute()
  );
};

const registerLoginRoute = (app: FastifyInstance, deps: ApiDependencies) => {
  app.post("/api/auth/login", async (request, reply) => {
    const body = parse(loginSchema, request.body);
    const session = await new LoginUseCase(deps.authService, deps.sessionTokens).execute(body);
    if (!session) return reply.code(401).send({ message: "Invalid credentials" });
    return session;
  });
};

const registerSessionRoute = (app: FastifyInstance) => {
  app.get("/api/auth/session", async (request) => {
    await app.authenticate(request);
    return new GetCurrentSessionUseCase({
      getCurrentUser: async () => request.currentUser!
    }).execute();
  });
};
