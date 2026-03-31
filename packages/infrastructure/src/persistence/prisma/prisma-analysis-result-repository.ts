import type { AnalysisResultRepository } from "@gatekeeper/application";
import type { Prisma, PrismaClient } from "@prisma/client";

const toDomain = (entry: {
  artifactId: string;
  scanner: string;
  status: string;
  errorMessage: string | null;
  summary: unknown;
  createdAt: Date;
}) => ({
  artifactId: entry.artifactId,
  scanner: entry.scanner,
  status: entry.status as "completed" | "fallback" | "failed",
  errorMessage: entry.errorMessage ?? undefined,
  summary: entry.summary as Record<string, unknown>,
  createdAt: entry.createdAt.toISOString()
});

export class PrismaAnalysisResultRepository implements AnalysisResultRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(entry: {
    artifactId: string;
    scanner: string;
    status: "completed" | "fallback" | "failed";
    errorMessage?: string;
    summary: Record<string, unknown>;
  }) {
    const created = await this.prisma.analysisResult.create({
      data: {
        artifactId: entry.artifactId,
        scanner: entry.scanner,
        status: entry.status,
        errorMessage: entry.errorMessage,
        summary: entry.summary as unknown as Prisma.InputJsonValue
      }
    });
    return toDomain(created);
  }

  async listByArtifactId(artifactId: string) {
    const results = await this.prisma.analysisResult.findMany({
      where: { artifactId },
      orderBy: { createdAt: "desc" }
    });
    return results.map(toDomain);
  }
}
