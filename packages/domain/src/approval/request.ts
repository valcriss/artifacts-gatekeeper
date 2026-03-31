import type { ApprovalRequest } from "../artifact/types.js";

export const createApprovalRequest = (
  id: string,
  artifactId: string,
  requestedBy: string,
  reason: string
): ApprovalRequest => ({
  id,
  artifactId,
  requestedBy,
  reason,
  status: "pending"
});

