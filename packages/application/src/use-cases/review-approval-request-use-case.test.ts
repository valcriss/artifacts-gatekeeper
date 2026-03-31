import { describe, expect, it, vi } from "vitest";
import { ReviewApprovalRequestUseCase } from "./review-approval-request-use-case.js";

const currentUser = {
  getCurrentUser: vi.fn(async () => ({
    email: "admin@gatekeeper.local",
    role: "admin" as const
  }))
};

const baseRequest = {
  id: "request-1",
  artifactId: "artifact-1",
  requestedBy: "guest@gatekeeper.local",
  reason: "Need approval",
  status: "pending" as const
};

describe("ReviewApprovalRequestUseCase", () => {
  it("approves the request and syncs the artifact decision", async () => {
    const requests = {
      findById: vi.fn(async () => baseRequest),
      review: vi.fn(async () => ({ ...baseRequest, status: "approved" as const })),
      create: vi.fn(),
      list: vi.fn()
    };
    const decisions = { save: vi.fn(async (value) => value), findLatestByArtifactId: vi.fn() };
    const auditLogs = { record: vi.fn(async () => undefined) };
    const useCase = new ReviewApprovalRequestUseCase(
      requests as never,
      {
        findLatestStateById: vi.fn(async () => ({
          id: "artifact-1",
          catalogKey: "npm:pkg:1.0.0",
          type: "npm",
          displayName: "pkg@1.0.0",
          requestedVersionOrTag: "1.0.0",
          resolvedVersionOrDigest: "1.0.0",
          metadataSummary: { ecosystem: "npm", version: "1.0.0", immutableDigest: null },
          analysisSummary: {
            source: "analysis",
            effectiveStatus: "approved",
            topReasons: [],
            scanStatus: "completed",
            scanner: "trivy",
            resolvedVersion: "1.0.0",
            vulnerabilities: null,
            unavailableReason: null,
            quarantined: false
          },
          decision: null
        }))
      } as never,
      decisions as never,
      currentUser,
      auditLogs,
      { create: vi.fn(async () => undefined) } as never
    );

    const result = await useCase.execute({
      requestId: "request-1",
      status: "approved",
      reviewComment: "Approved"
    });

    expect(result.request.status).toBe("approved");
    expect(result.request.artifact?.displayName).toBe("pkg@1.0.0");
    expect(result.artifactDecision?.status).toBe("approved");
    expect(decisions.save).toHaveBeenCalledOnce();
    expect(auditLogs.record).toHaveBeenCalled();
  });

  it("rejects the request and only audits the rejection", async () => {
    const requests = {
      findById: vi.fn(async () => baseRequest),
      review: vi.fn(async () => ({ ...baseRequest, status: "rejected" as const })),
      create: vi.fn(),
      list: vi.fn()
    };
    const decisions = { save: vi.fn(async (value) => value), findLatestByArtifactId: vi.fn() };
    const auditLogs = { record: vi.fn(async () => undefined) };
    const useCase = new ReviewApprovalRequestUseCase(
      requests as never,
      {
        findLatestStateById: vi.fn(async () => ({
          id: "artifact-1",
          catalogKey: "npm:pkg:1.0.0",
          type: "npm",
          displayName: "pkg@1.0.0",
          requestedVersionOrTag: "1.0.0",
          resolvedVersionOrDigest: "1.0.0",
          metadataSummary: { ecosystem: "npm", version: "1.0.0", immutableDigest: null },
          analysisSummary: {
            source: "analysis",
            effectiveStatus: "approved",
            topReasons: [],
            scanStatus: "completed",
            scanner: "trivy",
            resolvedVersion: "1.0.0",
            vulnerabilities: null,
            unavailableReason: null,
            quarantined: false
          },
          decision: null
        }))
      } as never,
      decisions as never,
      currentUser,
      auditLogs,
      { create: vi.fn(async () => undefined) } as never
    );

    const result = await useCase.execute({
      requestId: "request-1",
      status: "rejected",
      reviewComment: "Rejected"
    });

    expect(result.request.status).toBe("rejected");
    expect(result.request.artifact?.displayName).toBe("pkg@1.0.0");
    expect(result.artifactDecision).toBeNull();
    expect(decisions.save).not.toHaveBeenCalled();
    expect(auditLogs.record).toHaveBeenCalledOnce();
  });

  it("throws when the approval request does not exist", async () => {
    const useCase = new ReviewApprovalRequestUseCase(
      {
        findById: vi.fn(async () => null),
        review: vi.fn(),
        create: vi.fn(),
        list: vi.fn()
      } as never,
      { findLatestStateById: vi.fn() } as never,
      { save: vi.fn(), findLatestByArtifactId: vi.fn() } as never,
      currentUser,
      { record: vi.fn() },
      { create: vi.fn(async () => undefined) } as never
    );

    await expect(
      useCase.execute({ requestId: "missing", status: "approved" })
    ).rejects.toThrow("Approval request not found");
  });

  it("returns a null artifact reference when the projected latest state is unavailable", async () => {
    const requests = {
      findById: vi.fn(async () => baseRequest),
      review: vi.fn(async () => ({ ...baseRequest, status: "rejected" as const })),
      create: vi.fn(),
      list: vi.fn()
    };
    const useCase = new ReviewApprovalRequestUseCase(
      requests as never,
      { findLatestStateById: vi.fn(async () => null) } as never,
      { save: vi.fn(), findLatestByArtifactId: vi.fn() } as never,
      currentUser,
      { record: vi.fn(async () => undefined) },
      { create: vi.fn(async () => undefined) } as never
    );

    const result = await useCase.execute({
      requestId: "request-1",
      status: "rejected",
      reviewComment: "Rejected"
    });

    expect(result.request.artifact).toBeNull();
  });
});
