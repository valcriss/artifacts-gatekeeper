import type { ArtifactStateReferenceDto } from "./artifact-state-reference.js";

export interface ApprovalRequestViewDto {
  id: string;
  artifactId: string;
  requestedBy: string;
  reason: string;
  status: string;
  reviewedBy?: string;
  reviewComment?: string;
  createdAt?: string;
  artifact?: ArtifactStateReferenceDto | null;
}
