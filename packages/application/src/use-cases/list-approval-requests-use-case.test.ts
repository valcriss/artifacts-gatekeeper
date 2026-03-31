import { describe, expect, it, vi } from "vitest";
import { ListApprovalRequestsUseCase } from "./list-approval-requests-use-case.js";

describe("ListApprovalRequestsUseCase", () => {
  it("enriches requests with artifact identity when available", async () => {
    const useCase = new ListApprovalRequestsUseCase(
      {
        list: vi.fn(async () => [
          {
            id: "request-1",
            artifactId: "artifact-1",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need access",
            status: "pending",
            createdAt: "2026-03-31T00:00:00.000Z"
          }
        ])
      } as never,
      {
        listLatestStatesByIds: vi.fn(async () => [
          {
            id: "artifact-1",
            catalogKey: "python:requests:2.32.3",
            type: "python",
            displayName: "requests 2.32.3 / unresolved",
            requestedVersionOrTag: "2.32.3",
            resolvedVersionOrDigest: "2.32.3",
            metadataSummary: { ecosystem: "python", version: "2.32.3", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "approved",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: "2.32.3",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: null
          }
        ])
      } as never
    );

    const result = await useCase.execute();
    expect(result[0]?.artifact?.displayName).toBe("requests 2.32.3 / unresolved");
    expect(result[0]?.artifact?.catalogKey).toBe("python:requests:2.32.3");
    expect(result[0]?.artifact?.type).toBe("python");
    expect(result[0]?.artifact?.resolvedVersionOrDigest).toBe("2.32.3");
  });

  it("falls back to artifact id when the artifact no longer exists", async () => {
    const useCase = new ListApprovalRequestsUseCase(
      {
        list: vi.fn(async () => [
          {
            id: "request-2",
            artifactId: "missing-artifact",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need access",
            status: "rejected",
            createdAt: "2026-03-31T00:00:00.000Z"
          }
        ])
      } as never,
      { listLatestStatesByIds: vi.fn(async () => []) } as never
    );

    const result = await useCase.execute();
    expect(result[0]?.artifact).toBeNull();
  });

  it("formats docker references with digest when available", async () => {
    const useCase = new ListApprovalRequestsUseCase(
      {
        list: vi.fn(async () => [
          {
            id: "request-3",
            artifactId: "artifact-docker-1",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need nginx digest",
            status: "pending"
          }
        ])
      } as never,
      {
        listLatestStatesByIds: vi.fn(async () => [
          {
            id: "artifact-docker-1",
            catalogKey: "docker:library/nginx:sha256:abc",
            type: "docker",
            displayName: "library/nginx:stable",
            requestedVersionOrTag: "stable",
            resolvedVersionOrDigest: "sha256:abc",
            metadataSummary: { ecosystem: "docker", version: "stable", immutableDigest: "sha256:abc" },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "approved",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              resolvedDigest: "sha256:abc",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: null
          }
        ])
      } as never
    );

    const result = await useCase.execute();

    expect(result[0]?.artifact?.displayName).toBe("library/nginx:stable");
    expect(result[0]?.artifact?.resolvedVersionOrDigest).toBe("sha256:abc");
  });

  it("formats npm references with explicit versions", async () => {
    const useCase = new ListApprovalRequestsUseCase(
      {
        list: vi.fn(async () => [
          {
            id: "request-4",
            artifactId: "artifact-npm-1",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need lodash",
            status: "approved"
          }
        ])
      } as never,
      {
        listLatestStatesByIds: vi.fn(async () => [
          {
            id: "artifact-npm-1",
            catalogKey: "npm:lodash:4.17.21",
            type: "npm",
            displayName: "lodash@4.17.21",
            requestedVersionOrTag: "4.17.21",
            resolvedVersionOrDigest: "4.17.21",
            metadataSummary: { ecosystem: "npm", version: "4.17.21", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "approved",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: "4.17.21",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: null
          }
        ])
      } as never
    );

    const result = await useCase.execute();

    expect(result[0]?.artifact?.displayName).toBe("lodash@4.17.21");
    expect(result[0]?.artifact?.resolvedVersionOrDigest).toBe("4.17.21");
  });

  it("falls back to latest-like references when ecosystem metadata is incomplete", async () => {
    const useCase = new ListApprovalRequestsUseCase(
      {
        list: vi.fn(async () => [
          {
            id: "request-5",
            artifactId: "artifact-python-2",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need package",
            status: "pending"
          },
          {
            id: "request-6",
            artifactId: "artifact-docker-2",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need image",
            status: "pending"
          }
        ])
      } as never,
      {
        listLatestStatesByIds: vi.fn(async () => [
          {
            id: "artifact-python-2",
            catalogKey: "python:demo",
            type: "python",
            displayName: "demo latest / unresolved",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "python", version: "latest", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "approved",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: null
          },
          {
            id: "artifact-docker-2",
            catalogKey: "docker:library/demo",
            type: "docker",
            displayName: "library/demo:latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "docker", version: "latest", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "approved",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: null
          }
        ])
      } as never
    );

    const result = await useCase.execute();

    expect(result[0]?.artifact?.requestedVersionOrTag).toBe("latest");
    expect(result[1]?.artifact?.displayName).toBe("library/demo:latest");
    expect(result[1]?.artifact?.requestedVersionOrTag).toBe("latest");
  });

  it("loads only the projected latest states for requested artifact ids", async () => {
    const listLatestStatesByIds = vi.fn(async () => []);
    const useCase = new ListApprovalRequestsUseCase(
      {
        list: vi.fn(async () => [
          {
            id: "request-7",
            artifactId: "artifact-shared",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need access",
            status: "pending"
          },
          {
            id: "request-8",
            artifactId: "artifact-shared",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need access again",
            status: "pending"
          },
          {
            id: "request-9",
            artifactId: "artifact-other",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need second artifact",
            status: "pending"
          }
        ])
      } as never,
      { listLatestStatesByIds } as never
    );

    await useCase.execute();

    expect(listLatestStatesByIds).toHaveBeenCalledWith(["artifact-shared", "artifact-other"]);
  });
});
