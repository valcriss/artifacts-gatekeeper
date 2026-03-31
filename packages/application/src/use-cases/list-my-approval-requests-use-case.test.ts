import { describe, expect, it, vi } from "vitest";
import { ListMyApprovalRequestsUseCase } from "./list-my-approval-requests-use-case.js";

describe("ListMyApprovalRequestsUseCase", () => {
  it("loads only the current user's requests and enriches them with projected artifact state", async () => {
    const listByRequestedBy = vi.fn(async () => [
      {
        id: "request-1",
        artifactId: "artifact-1",
        requestedBy: "guest@gatekeeper.local",
        reason: "Need access",
        status: "pending",
        createdAt: "2026-03-31T00:00:00.000Z"
      }
    ]);
    const useCase = new ListMyApprovalRequestsUseCase(
      {
        create: vi.fn(),
        findById: vi.fn(),
        list: vi.fn(),
        listByRequestedBy,
        listByArtifactId: vi.fn(),
        review: vi.fn()
      } as never,
      {
        listLatestStatesByIds: vi.fn(async () => [
          {
            id: "artifact-1",
            catalogKey: "npm:lodash:4.17.21",
            type: "npm",
            displayName: "lodash@4.17.21",
            requestedVersionOrTag: "4.17.21",
            resolvedVersionOrDigest: "4.17.21",
            metadataSummary: { ecosystem: "npm", version: "4.17.21", immutableDigest: null },
            analysisSummary: {
              source: "analysis",
              effectiveStatus: "warn",
              topReasons: [],
              scanStatus: "completed",
              scanner: "trivy",
              resolvedVersion: "4.17.21",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: null
          }
        ])
      } as never,
      {
        getCurrentUser: vi.fn(async () => ({
          email: "guest@gatekeeper.local",
          role: "guest" as const
        }))
      }
    );

    const result = await useCase.execute();

    expect(listByRequestedBy).toHaveBeenCalledWith("guest@gatekeeper.local");
    expect(result[0]?.artifact?.displayName).toBe("lodash@4.17.21");
    expect(result[0]?.requestedBy).toBe("guest@gatekeeper.local");
  });
});
