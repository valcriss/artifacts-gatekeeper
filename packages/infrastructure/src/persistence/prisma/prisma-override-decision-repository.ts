import type { OverrideDecisionRepository } from "@gatekeeper/application";
import type { PrismaClient } from "@prisma/client";

const toDomain = (entry: {
  artifactId: string;
  status: "approved" | "warn" | "review" | "blocked";
  reason: string;
  createdBy: string;
  createdAt: Date;
}) => ({
  artifactId: entry.artifactId,
  status: entry.status,
  reason: entry.reason,
  createdBy: entry.createdBy,
  createdAt: entry.createdAt.toISOString()
});

export class PrismaOverrideDecisionRepository implements OverrideDecisionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(entry: {
    artifactId: string;
    status: "approved" | "warn" | "review" | "blocked";
    reason: string;
    createdBy: string;
  }) {
    const created = await this.prisma.overrideDecision.create({ data: entry });
    return toDomain(created);
  }

  async listByArtifactId(artifactId: string) {
    const entries = await this.prisma.overrideDecision.findMany({
      where: { artifactId },
      orderBy: { createdAt: "desc" }
    });
    return entries.map(toDomain);
  }
}
