import type { GatekeeperMode } from "@gatekeeper/domain";

export interface StoredPlatformConfig {
  mode: GatekeeperMode;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface PlatformConfigRepository {
  get(): Promise<StoredPlatformConfig | null>;
  saveMode(mode: GatekeeperMode, updatedBy: string): Promise<StoredPlatformConfig>;
}
