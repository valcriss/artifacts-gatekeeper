import type { ApprovalRequest } from "@gatekeeper/domain";

export interface ApprovalRequestRepository {
  create(request: ApprovalRequest): Promise<ApprovalRequest>;
  findById(requestId: string): Promise<ApprovalRequest | null>;
  list(): Promise<Array<ApprovalRequest & { createdAt?: string }>>;
  listByRequestedBy(requestedBy: string): Promise<Array<ApprovalRequest & { createdAt?: string }>>;
  listByArtifactId(artifactId: string): Promise<ApprovalRequest[]>;
  review(
    requestId: string,
    status: "approved" | "rejected",
    reviewedBy: string,
    reviewComment?: string
  ): Promise<ApprovalRequest>;
}
