import Fastify from "fastify";
import cors from "@fastify/cors";
import { authPlugin } from "./plugins/auth.js";
import { registerRoutes } from "./routes/index.js";
import type { ApiDependencies } from "./types.js";

export const buildApp = async (deps: ApiDependencies) => {
  const app = Fastify({ logger: false });
  app.decorate("config", { JWT_SECRET: process.env.JWT_SECRET ?? "change-me" });
  deps.sessionTokens.sign = async (user) => app.jwt.sign(user);
  await app.register(cors, { origin: true });
  await app.register(authPlugin);
  await registerRoutes(app, deps);
  return app;
};
