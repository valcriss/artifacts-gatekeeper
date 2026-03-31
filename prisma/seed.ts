import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const hashPassword = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const defaultWeights = {
  vulnerabilities: 25,
  supplyChain: 20,
  provenance: 15,
  freshness: 10,
  maintenance: 10,
  reputation: 10,
  hygiene: 10
};

const defaultThresholds = {
  warn: 40,
  review: 60,
  block: 80
};

async function main() {
  await seedUsers();
  await seedScoringConfig();
  await seedPlatformConfig();
}

async function seedUsers() {
  await prisma.user.upsert({
    where: { email: "admin@gatekeeper.local" },
    update: {},
    create: {
      email: "admin@gatekeeper.local",
      password: hashPassword("admin123"),
      role: "admin"
    }
  });

  await prisma.user.upsert({
    where: { email: "guest@gatekeeper.local" },
    update: {},
    create: {
      email: "guest@gatekeeper.local",
      password: hashPassword("guest123"),
      role: "guest"
    }
  });
}

async function seedScoringConfig() {
  await prisma.scoringConfig.upsert({
    where: { version: 1 },
    update: {},
    create: {
      version: 1,
      weights: defaultWeights,
      thresholds: defaultThresholds,
      createdBy: "admin@gatekeeper.local"
    }
  });
}

async function seedPlatformConfig() {
  await prisma.platformConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      mode: "observation",
      updatedBy: "admin@gatekeeper.local"
    }
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
