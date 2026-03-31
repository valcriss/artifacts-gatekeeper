import { createApprovalRequest } from "@gatekeeper/domain";
import type { ApprovalRequestRepository } from "../ports/approval-request-repository.js";

export class CreateApprovalRequestUseCase {
  constructor(private readonly requests: ApprovalRequestRepository) {}

  execute(input: {
    id: string;
    artifactId: string;
    requestedBy: string;
    reason: string;
  }) {
    const request = createApprovalRequest(
      input.id,
      input.artifactId,
      input.requestedBy,
      input.reason
    );
    return this.requests.create(request);
  }
}

