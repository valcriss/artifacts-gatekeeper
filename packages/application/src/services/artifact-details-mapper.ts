import type { ArtifactDecision, ArtifactFile } from "@gatekeeper/domain";
import type { AnalysisResultEntry } from "../ports/analysis-result-repository.js";
import type { ArtifactDetailsDto } from "../dto/artifact-details.js";
import type { ApprovalRequestViewDto } from "../dto/approval-request-view.js";
import { toArtifactListItemDto } from "./artifact-list-item-mapper.js";

export const toArtifactDetailsDto = (input: {
  artifact: Parameters<typeof toArtifactListItemDto>[0];
  decision: ArtifactDecision | null;
  decisionHistory: ArtifactDecision[];
  approvalHistory: Awaited<ApprovalHistorySource>;
  artifactFiles: ArtifactFile[];
  overrideHistory: ArtifactDetailsDto["overrideHistory"];
  analysisHistory: AnalysisResultEntry[];
  auditTrail: ArtifactDetailsDto["auditTrail"];
}): ArtifactDetailsDto => ({
  ...toArtifactListItemDto(input.artifact, input.decision),
  decision: input.decision,
  decisionHistory: input.decisionHistory,
  approvalHistory: input.approvalHistory.map(toApprovalHistoryEntry),
  artifactFiles: input.artifactFiles.map(toArtifactFileEntry),
  overrideHistory: input.overrideHistory,
  analysisHistory: input.analysisHistory.map(toAnalysisHistoryEntry),
  auditTrail: input.auditTrail
});

type ApprovalHistorySource = Promise<
  Array<{
    id: string;
    artifactId: string;
    requestedBy: string;
    reason: string;
    status: string;
    reviewedBy?: string;
    reviewComment?: string;
    createdAt?: string;
  }>
>;

const toApprovalHistoryEntry = (
  entry: Awaited<ApprovalHistorySource>[number]
): ApprovalRequestViewDto => ({
  id: entry.id,
  artifactId: entry.artifactId,
  requestedBy: entry.requestedBy,
  reason: entry.reason,
  status: entry.status,
  reviewedBy: entry.reviewedBy,
  reviewComment: entry.reviewComment,
  createdAt: entry.createdAt
});

const toArtifactFileEntry = (file: ArtifactFile) => ({
  name: file.name,
  version: file.version,
  kind: file.kind,
  platform: file.platform,
  requiresPython: file.requiresPython,
  yanked: file.yanked
});

const toAnalysisHistoryEntry = (entry: AnalysisResultEntry) => ({
  artifactId: entry.artifactId,
  scanner: entry.scanner,
  status: entry.status,
  errorMessage: entry.errorMessage,
  summary: entry.summary,
  createdAt: entry.createdAt
});
