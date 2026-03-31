import { PrismaClient } from "@prisma/client";

let prismaClient: PrismaClient | null = null;

export const getPrismaClient = () => {
  prismaClient ??= new PrismaClient();
  return prismaClient;
};

