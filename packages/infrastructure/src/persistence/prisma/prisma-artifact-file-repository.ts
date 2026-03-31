import type { ArtifactFileRepository } from "@gatekeeper/application";
import type { ArtifactFile, ArtifactFile as DomainArtifactFile } from "@gatekeeper/domain";
import type { PrismaClient } from "@prisma/client";

const toDomain = (file: {
  name: string;
  version: string | null;
  kind: string;
  platform: string | null;
  requiresPython: string | null;
  yanked: boolean;
}): DomainArtifactFile => ({
  name: file.name,
  version: file.version ?? undefined,
  kind: file.kind as ArtifactFile["kind"],
  platform: file.platform ?? undefined,
  requiresPython: file.requiresPython ?? undefined,
  yanked: file.yanked
});

const toCreateInput = (artifactId: string, file: ArtifactFile) => ({
  artifactId,
  version: file.version,
  name: file.name,
  kind: file.kind,
  platform: file.platform,
  requiresPython: file.requiresPython,
  yanked: file.yanked ?? false
});

export class PrismaArtifactFileRepository implements ArtifactFileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listByArtifactId(artifactId: string) {
    const files = await this.prisma.artifactFile.findMany({
      where: { artifactId },
      orderBy: [{ yanked: "asc" }, { kind: "asc" }, { name: "asc" }]
    });
    return files.map(toDomain);
  }

  async replaceForArtifact(artifactId: string, files: ArtifactFile[]) {
    await this.prisma.artifactFile.deleteMany({ where: { artifactId } });
    if (!files.length) return [];
    await this.prisma.artifactFile.createMany({
      data: files.map((file) => toCreateInput(artifactId, file))
    });
    return this.listByArtifactId(artifactId);
  }
}
