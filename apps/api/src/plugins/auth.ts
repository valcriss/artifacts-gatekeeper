import fp from "fastify-plugin";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance, FastifyRequest } from "fastify";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: {
      email: string;
      role: "guest" | "admin";
    };
    user: {
      email: string;
      role: "guest" | "admin";
    };
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate(request: FastifyRequest): Promise<void>;
    config: {
      JWT_SECRET: string;
    };
  }

  interface FastifyRequest {
    currentUser?: {
      email: string;
      role: "guest" | "admin";
    };
  }
}

const authenticate = async (request: FastifyRequest) => {
  await request.jwtVerify();
  request.currentUser = request.user;
};

export const authPlugin = fp(async (app: FastifyInstance) => {
  await app.register(fastifyJwt, { secret: app.config.JWT_SECRET });
  app.decorate("authenticate", authenticate);
});

