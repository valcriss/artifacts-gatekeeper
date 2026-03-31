import type { GatekeeperMode } from "@gatekeeper/domain";
import type { PlatformConfigDto } from "../dto/platform-config.js";
import type {
  AuditLogRepository,
  CurrentUserProvider,
  PlatformConfigRepository
} from "../index.js";

export class UpdatePlatformModeUseCase {
  constructor(
    private readonly configs: PlatformConfigRepository,
    private readonly currentUser: CurrentUserProvider,
    private readonly auditLogs: AuditLogRepository,
    private readonly defaults: Pick<PlatformConfigDto, "features">
  ) {}

  async execute(mode: GatekeeperMode): Promise<PlatformConfigDto> {
    const user = await this.currentUser.getCurrentUser();
    const previous = await this.configs.get();
    const saved = await this.configs.saveMode(mode, user.email);
    await this.recordAudit(user.email, previous?.mode ?? null, saved);
    this.logModeChange(previous?.mode ?? null, saved);
    return this.toDto(saved);
  }

  private recordAudit(
    actorEmail: string,
    previousMode: GatekeeperMode | null,
    saved: Awaited<ReturnType<PlatformConfigRepository["saveMode"]>>
  ) {
    return this.auditLogs.record({
      actorEmail,
      action: "platform.mode.updated",
      targetType: "platform-config",
      targetId: "default",
      payload: {
        previousMode,
        nextMode: saved.mode,
        updatedBy: saved.updatedBy,
        updatedAt: saved.updatedAt
      }
    });
  }

  private logModeChange(
    previousMode: GatekeeperMode | null,
    saved: Awaited<ReturnType<PlatformConfigRepository["saveMode"]>>
  ) {
    console.info(JSON.stringify({
      scope: "platform",
      event: "platform.mode.updated",
      previousMode,
      nextMode: saved.mode,
      updatedBy: saved.updatedBy
    }));
  }

  private toDto(
    saved: Awaited<ReturnType<PlatformConfigRepository["saveMode"]>>
  ): PlatformConfigDto {
    return {
      mode: saved.mode,
      features: this.defaults.features,
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy
    };
  }
}
