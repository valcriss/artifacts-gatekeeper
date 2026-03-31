import { defaultPolicy, type ScoringPolicy } from "@gatekeeper/domain";
import type { ScoringConfigRepository } from "@gatekeeper/application";
import type { Prisma, PrismaClient } from "@prisma/client";

const toPolicy = (config: {
  version: number;
  weights: unknown;
  thresholds: unknown;
  createdBy: string;
  createdAt: Date;
}) => ({
  version: config.version,
  createdBy: config.createdBy,
  createdAt: config.createdAt.toISOString(),
  policy: {
    weights: config.weights as ScoringPolicy["weights"],
    thresholds: config.thresholds as ScoringPolicy["thresholds"]
  }
});

export class PrismaScoringConfigRepository implements ScoringConfigRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getActive() {
    const config = await this.prisma.scoringConfig.findFirst({
      orderBy: { version: "desc" }
    });
    if (!config) return { version: 0, policy: defaultPolicy };
    return toPolicy(config);
  }

  async listVersions() {
    const configs = await this.prisma.scoringConfig.findMany({
      orderBy: { version: "desc" }
    });
    return configs.map(toPolicy);
  }

  async save(policy: ScoringPolicy, createdBy: string) {
    const latest = await this.prisma.scoringConfig.findFirst({
      orderBy: { version: "desc" }
    });
    const created = await this.prisma.scoringConfig.create({
      data: {
        version: (latest?.version ?? 0) + 1,
        weights: policy.weights as unknown as Prisma.InputJsonValue,
        thresholds: policy.thresholds as unknown as Prisma.InputJsonValue,
        createdBy
      }
    });
    return toPolicy(created);
  }
}
