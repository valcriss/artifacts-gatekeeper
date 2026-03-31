import type { ApprovalRequestRepository } from "@gatekeeper/application";
import type { ApprovalRequest } from "@gatekeeper/domain";
import type { PrismaClient } from "@prisma/client";

const toDomain = (request: {
  id: string;
  artifactId: string;
  requestedBy: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  reviewedBy?: string | null;
  reviewComment?: string | null;
  createdAt?: Date;
}): ApprovalRequest => ({
  id: request.id,
  artifactId: request.artifactId,
  requestedBy: request.requestedBy,
  reason: request.reason,
  status: request.status,
  reviewedBy: request.reviewedBy ?? undefined,
  reviewComment: request.reviewComment ?? undefined,
  createdAt: request.createdAt?.toISOString()
});

export class PrismaApprovalRequestRepository implements ApprovalRequestRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(request: ApprovalRequest) {
    const created = await this.prisma.approvalRequest.create({ data: request });
    return toDomain(created);
  }

  async findById(requestId: string) {
    const request = await this.prisma.approvalRequest.findUnique({ where: { id: requestId } });
    return request ? toDomain(request) : null;
  }

  async list() {
    const requests = await this.prisma.approvalRequest.findMany({
      orderBy: { createdAt: "desc" }
    });
    return requests.map(toDomain);
  }

  async listByRequestedBy(requestedBy: string) {
    const requests = await this.prisma.approvalRequest.findMany({
      where: { requestedBy },
      orderBy: { createdAt: "desc" }
    });
    return requests.map(toDomain);
  }

  async listByArtifactId(artifactId: string) {
    const requests = await this.prisma.approvalRequest.findMany({
      where: { artifactId },
      orderBy: { createdAt: "desc" }
    });
    return requests.map(toDomain);
  }

  async review(
    requestId: string,
    status: "approved" | "rejected",
    reviewedBy: string,
    reviewComment?: string
  ) {
    const updated = await this.prisma.approvalRequest.update({
      where: { id: requestId },
      data: { status, reviewedBy, reviewComment }
    });
    return toDomain(updated);
  }
}
