import type { ArtifactDecision } from "@gatekeeper/domain";
import type { ApprovalRequestViewDto } from "./approval-request-view.js";
import type { ArtifactListItemDto } from "./artifact-list-item.js";
import type { AnalysisResultEntry } from "../ports/analysis-result-repository.js";

export interface ArtifactDetailsDto extends Omit<ArtifactListItemDto, "decision"> {
  decision: ArtifactDecision | null;
  decisionHistory: ArtifactDecision[];
  approvalHistory: ApprovalRequestViewDto[];
  artifactFiles: Array<{
    name: string;
    version?: string;
    kind: "wheel" | "sdist" | "image";
    platform?: string;
    requiresPython?: string;
    yanked?: boolean;
  }>;
  overrideHistory: Array<{
    createdBy: string;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  analysisHistory: AnalysisResultEntry[];
  auditTrail: Array<{
    actorEmail: string;
    action: string;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
    createdAt: string;
  }>;
}
