import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { RequestCurrentUserProvider } from "@gatekeeper/infrastructure";
import type { ApiDependencies } from "../types.js";

export const parse = <T>(schema: { parse(value: unknown): T }, value: unknown) =>
  schema.parse(value);

export const requireAdmin = async (
  app: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply
) => {
  await app.authenticate(request);
  if (request.currentUser?.role === "admin") return;
  reply.code(403);
  throw new Error("Admin access required");
};

export const createHttpError = (statusCode: number, message: string) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

export const ensureFeatureEnabled = (
  enabled: boolean,
  ecosystem: "npm" | "python" | "docker"
) => {
  if (enabled) return;
  throw createHttpError(404, `${ecosystem} support is disabled`);
};

export const ensureArtifactFeatureEnabled = async (
  deps: ApiDependencies,
  artifactId: string
) => {
  const artifact = await deps.artifacts.findById(artifactId);
  if (!artifact) throw createHttpError(404, "Artifact not found");
  const type = artifact.identifier.type;
  ensureFeatureEnabled(deps.features[type], type);
  return artifact;
};

export const currentUser = (request: FastifyRequest) =>
  new RequestCurrentUserProvider(request.currentUser!);

export const buildApprovalRequestInput = (
  request: FastifyRequest,
  body: { artifactId: string; reason: string }
) => ({
  id: randomUUID(),
  artifactId: body.artifactId,
  requestedBy: request.currentUser!.email,
  reason: body.reason
});

export const readRequestIdParam = (request: FastifyRequest) =>
  (request.params as { id: string }).id;
