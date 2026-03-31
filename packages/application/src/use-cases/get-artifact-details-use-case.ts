import type { ArtifactDetailsDto } from "../dto/artifact-details.js";
import type {
  ArtifactRepository,
  DecisionRepository
} from "../ports/artifact-repository.js";
import type { ApprovalRequestRepository } from "../ports/approval-request-repository.js";
import type { AnalysisResultRepository } from "../ports/analysis-result-repository.js";
import type { ArtifactFileRepository } from "../ports/artifact-file-repository.js";
import type { AuditLogRepository } from "../ports/audit-log-repository.js";
import type { OverrideDecisionRepository } from "../ports/override-decision-repository.js";
import { toArtifactDetailsDto } from "../services/artifact-details-mapper.js";

export class GetArtifactDetailsUseCase {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly decisions: DecisionRepository,
    private readonly requests: ApprovalRequestRepository,
    private readonly analyses: AnalysisResultRepository,
    private readonly artifactFiles: ArtifactFileRepository,
    private readonly auditLogs: AuditLogRepository,
    private readonly overrides: OverrideDecisionRepository
  ) {}

  async execute(id: string): Promise<ArtifactDetailsDto | null> {
    const artifact = await this.artifacts.findById(id);
    if (!artifact) return null;
    const decision = await this.decisions.findLatestByArtifactId(id);
    const auditTrail = await this.auditLogs.listForTarget("artifact", id);
    return toArtifactDetailsDto({
      artifact,
      decision,
      decisionHistory: await this.decisions.listByArtifactId(id),
      approvalHistory: await this.requests.listByArtifactId(id),
      artifactFiles: await this.artifactFiles.listByArtifactId(id),
      overrideHistory: (await this.overrides.listByArtifactId(id)).map(toOverrideHistory),
      analysisHistory: await this.analyses.listByArtifactId(id),
      auditTrail
    });
  }
}

const toOverrideHistory = (entry: {
  createdBy: string;
  reason: string;
  status: string;
  createdAt?: string;
}) => ({
  createdBy: entry.createdBy,
  reason: entry.reason,
  status: entry.status,
  createdAt: entry.createdAt ?? new Date(0).toISOString()
});
