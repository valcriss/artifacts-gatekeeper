import type { FastifyInstance } from "fastify";
import type { RouteUseCases } from "./route-use-cases.js";

export const registerDashboardRoutes = (
  app: FastifyInstance,
  useCases: RouteUseCases
) => {
  app.get("/api/dashboard", async () => useCases.getDashboard.execute());
};
