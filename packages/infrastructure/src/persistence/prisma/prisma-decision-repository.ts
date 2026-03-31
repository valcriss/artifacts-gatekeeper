import type { DecisionRepository } from "@gatekeeper/application";
import type { ArtifactDecision } from "@gatekeeper/domain";
import type { Prisma, PrismaClient } from "@prisma/client";

const toDomain = (decision: {
  artifactId: string;
  status: "approved" | "warn" | "review" | "blocked";
  effectiveStatus: "approved" | "warn" | "review" | "blocked";
  mode: string;
  score: number;
  breakdown: unknown;
  reasons: unknown;
  source: string;
}): ArtifactDecision => ({
  artifactId: decision.artifactId,
  status: decision.status,
  effectiveStatus: decision.effectiveStatus,
  mode: decision.mode as "observation" | "warn" | "enforce",
  score: decision.score,
  breakdown: decision.breakdown as ArtifactDecision["breakdown"],
  reasons: decision.reasons as ArtifactDecision["reasons"],
  source: decision.source as ArtifactDecision["source"]
});

export class PrismaDecisionRepository implements DecisionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listByArtifactId(artifactId: string) {
    const decisions = await this.prisma.decision.findMany({
      where: { artifactId },
      orderBy: { createdAt: "desc" }
    });
    return decisions.map(toDomain);
  }

  async findLatestByArtifactId(artifactId: string) {
    const decision = await this.prisma.decision.findFirst({
      where: { artifactId },
      orderBy: { createdAt: "desc" }
    });
    return decision ? toDomain(decision) : null;
  }

  async findLatestByArtifactIds(artifactIds: string[]) {
    if (!artifactIds.length) return {};
    const decisions = await this.prisma.decision.findMany({
      where: { artifactId: { in: artifactIds } },
      orderBy: [{ artifactId: "asc" }, { createdAt: "desc" }]
    });
    return decisions.reduce<Record<string, ArtifactDecision>>((result, decision) => {
      if (result[decision.artifactId]) return result;
      result[decision.artifactId] = toDomain(decision);
      return result;
    }, {});
  }

  async save(decision: ArtifactDecision) {
    const created = await this.prisma.decision.create({
      data: {
        artifactId: decision.artifactId,
        status: decision.status,
        effectiveStatus: decision.effectiveStatus,
        mode: decision.mode,
        score: decision.score,
        breakdown: decision.breakdown as unknown as Prisma.InputJsonValue,
        reasons: decision.reasons as unknown as Prisma.InputJsonValue,
        source: decision.source
      }
    });
    return toDomain(created);
  }
}
