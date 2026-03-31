import type { PlatformConfigRepository, StoredPlatformConfig } from "@gatekeeper/application";
import type { GatekeeperMode } from "@gatekeeper/domain";
import type { PrismaClient } from "@prisma/client";

const toStoredConfig = (config: {
  mode: string;
  updatedAt: Date;
  updatedBy: string;
}): StoredPlatformConfig => ({
  mode: config.mode as GatekeeperMode,
  updatedAt: config.updatedAt.toISOString(),
  updatedBy: config.updatedBy
});

export class PrismaPlatformConfigRepository implements PlatformConfigRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async get() {
    const config = await this.prisma.platformConfig.findUnique({
      where: { id: "default" }
    });
    return config ? toStoredConfig(config) : null;
  }

  async saveMode(mode: GatekeeperMode, updatedBy: string) {
    const config = await this.prisma.platformConfig.upsert({
      where: { id: "default" },
      update: { mode, updatedBy },
      create: {
        id: "default",
        mode,
        updatedBy
      }
    });
    return toStoredConfig(config);
  }
}
