import type { FastifyRequest } from "fastify";

export const readArtifactIdParam = (request: FastifyRequest) =>
  (request.params as { id: string }).id;

export const readNpmResolveParams = (request: FastifyRequest) =>
  request.params as { name: string };

export const readPythonResolveParams = (request: FastifyRequest) =>
  request.params as { name: string; version: string };

export const readDockerResolveParams = (request: FastifyRequest) =>
  request.params as { repository: string; tag: string };

export const readNestedDockerResolveParams = (request: FastifyRequest) =>
  request.params as { "*": string };
