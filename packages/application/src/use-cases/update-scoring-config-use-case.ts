import type { ScoringPolicy } from "@gatekeeper/domain";
import type { ScoringConfigSnapshotDto } from "../dto/scoring-config-view.js";
import type {
  AuditLogRepository,
  CurrentUserProvider,
  JobSchedulerPort,
  ScoringConfigRepository
} from "../index.js";
import { toScoringConfigSnapshotDto } from "../services/scoring-config-mapper.js";

export class UpdateScoringConfigUseCase {
  constructor(
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly currentUser: CurrentUserProvider,
    private readonly auditLogs: AuditLogRepository,
    private readonly scheduler?: JobSchedulerPort
  ) {}

  async execute(policy: ScoringPolicy): Promise<ScoringConfigSnapshotDto> {
    const user = await this.currentUser.getCurrentUser();
    const saved = await this.scoringConfigs.save(policy, user.email);
    await this.auditLogs.record({
      actorEmail: user.email,
      action: "scoring.updated",
      targetType: "scoring-config",
      targetId: "active",
      payload: saved as unknown as Record<string, unknown>
    });
    await this.scheduler?.enqueue("rescore-artifact", { policyVersion: "latest" });
    return toScoringConfigSnapshotDto(saved);
  }
}
