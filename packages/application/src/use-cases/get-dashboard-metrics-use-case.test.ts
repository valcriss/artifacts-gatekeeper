import { describe, expect, it, vi } from "vitest";
import { GetDashboardMetricsUseCase } from "./get-dashboard-metrics-use-case.js";

describe("GetDashboardMetricsUseCase", () => {
  it("aggregates effective statuses", async () => {
    const useCase = new GetDashboardMetricsUseCase(
      {
        search: vi.fn(async () => [
          { id: "a1", catalogKey: "a1", identifier: { type: "npm" as const, name: "a" }, metadata: {} },
          { id: "a2", catalogKey: "a2", identifier: { type: "npm" as const, name: "b" }, metadata: {} },
          { id: "a3", catalogKey: "a3", identifier: { type: "npm" as const, name: "c" }, metadata: {} }
        ]),
        listLatestStates: vi.fn(async () => [
          {
            id: "a1",
            catalogKey: "a1",
            type: "npm",
            displayName: "a@latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "npm", version: "latest", immutableDigest: null },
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
            decision: { effectiveStatus: "approved", status: "approved" }
          },
          {
            id: "a2",
            catalogKey: "a2",
            type: "npm",
            displayName: "b@latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "npm", version: "latest", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "warn",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "warn", status: "warn" }
          },
          {
            id: "a3",
            catalogKey: "a3",
            type: "npm",
            displayName: "c@latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "npm", version: "latest", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "blocked",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "blocked", status: "blocked" }
          }
        ]),
        listWithLatestDecision: vi.fn(async () => [
          {
            artifact: { id: "a1", catalogKey: "a1", identifier: { type: "npm" as const, name: "a" }, metadata: {} },
            decision: { effectiveStatus: "approved", status: "approved" }
          },
          {
            artifact: { id: "a2", catalogKey: "a2", identifier: { type: "npm" as const, name: "b" }, metadata: {} },
            decision: { effectiveStatus: "warn", status: "warn" }
          },
          {
            artifact: { id: "a3", catalogKey: "a3", identifier: { type: "npm" as const, name: "c" }, metadata: {} },
            decision: { effectiveStatus: "blocked", status: "blocked" }
          }
        ]),
        searchPageWithLatestDecision: vi.fn(),
        searchPageLatestState: vi.fn(),
        findById: vi.fn(),
        save: vi.fn(),
        findByCatalogKey: vi.fn()
      },
      {
        list: vi.fn(async () => [
          {
            id: "request-1",
            artifactId: "a3",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need artifact",
            status: "pending",
            createdAt: "2026-03-31T00:00:00.000Z"
          }
        ])
      } as never
    );
    const result = await useCase.execute();
    expect(result).toEqual({
      totalArtifacts: 3,
      approved: 1,
      warned: 1,
      blocked: 1,
      wouldBlockInEnforce: 1,
      ecosystems: [
        { type: "npm", total: 3, risky: 2, blocked: 1, pendingScans: 3 },
        { type: "python", total: 0, risky: 0, blocked: 0, pendingScans: 0 },
        { type: "docker", total: 0, risky: 0, blocked: 0, pendingScans: 0 }
      ],
      scanStatuses: {
        pending: 3,
        completed: 0,
        unavailable: 0
      },
      requests: {
        pending: 1,
        approved: 0,
        rejected: 0
      },
      attentionRequiredArtifacts: [
        {
          id: "a1",
          catalogKey: "a1",
          name: "a@latest",
          type: "npm",
          requestedVersionOrTag: "latest",
          resolvedVersionOrDigest: null,
          effectiveStatus: "approved",
          scanStatus: "pending",
          wouldBlockInEnforce: false
        },
        {
          id: "a2",
          catalogKey: "a2",
          name: "b@latest",
          type: "npm",
          requestedVersionOrTag: "latest",
          resolvedVersionOrDigest: null,
          effectiveStatus: "warn",
          scanStatus: "pending",
          wouldBlockInEnforce: false
        },
        {
          id: "a3",
          catalogKey: "a3",
          name: "c@latest",
          type: "npm",
          requestedVersionOrTag: "latest",
          resolvedVersionOrDigest: null,
          effectiveStatus: "blocked",
          scanStatus: "pending",
          wouldBlockInEnforce: true
        }
      ],
      wouldBlockArtifacts: [
        {
          id: "a3",
          catalogKey: "a3",
          name: "c@latest",
          type: "npm",
          requestedVersionOrTag: "latest",
          resolvedVersionOrDigest: null,
          effectiveStatus: "blocked",
          scanStatus: "pending",
          wouldBlockInEnforce: true
        }
      ],
      recentRiskyArtifacts: [
        {
          id: "a2",
          catalogKey: "a2",
          name: "b@latest",
          type: "npm",
          requestedVersionOrTag: "latest",
          resolvedVersionOrDigest: null,
          effectiveStatus: "warn",
          scanStatus: "pending",
          wouldBlockInEnforce: false
        },
        {
          id: "a3",
          catalogKey: "a3",
          name: "c@latest",
          type: "npm",
          requestedVersionOrTag: "latest",
          resolvedVersionOrDigest: null,
          effectiveStatus: "blocked",
          scanStatus: "pending",
          wouldBlockInEnforce: true
        }
      ],
      recentRequests: [
        {
          id: "request-1",
          artifactId: "a3",
          artifact: {
            id: "a3",
            catalogKey: "a3",
            type: "npm",
            displayName: "c@latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            effectiveStatus: "blocked",
            scanStatus: "pending"
          },
          status: "pending",
          requestedBy: "guest@gatekeeper.local",
          reviewedBy: undefined
        }
      ]
    });
  });

  it("falls back when a request references an unknown artifact", async () => {
    const useCase = new GetDashboardMetricsUseCase(
      {
        search: vi.fn(async () => [
          {
            id: "a1",
            catalogKey: "python:requests:2.32.3",
            identifier: { type: "python" as const, name: "requests", version: "2.32.3" },
            metadata: { latestAnalysisSummary: { status: "completed" } }
          }
        ]),
        listLatestStates: vi.fn(async () => [
          {
            id: "a1",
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
              scanStatus: "completed",
              scanner: null,
              resolvedVersion: "2.32.3",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "approved", status: "approved" }
          }
        ]),
        listWithLatestDecision: vi.fn(async () => [
          {
            artifact: {
              id: "a1",
              catalogKey: "python:requests:2.32.3",
              identifier: { type: "python" as const, name: "requests", version: "2.32.3" },
              metadata: { latestAnalysisSummary: { status: "completed" } }
            },
            decision: { effectiveStatus: "approved", status: "approved" }
          }
        ]),
        searchPageWithLatestDecision: vi.fn(),
        searchPageLatestState: vi.fn(),
        findById: vi.fn(),
        save: vi.fn(),
        findByCatalogKey: vi.fn()
      },
      {
        list: vi.fn(async () => [
          {
            id: "request-2",
            artifactId: "missing-artifact",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need artifact",
            status: "pending",
            createdAt: "2026-03-31T00:00:00.000Z"
          }
        ])
      } as never
    );

    const result = await useCase.execute();
    expect(result.recentRiskyArtifacts).toEqual([]);
    expect(result.recentRequests[0]?.artifact).toBeNull();
    expect(result.ecosystems[1]).toEqual({
      type: "python",
      total: 1,
      risky: 0,
      blocked: 0,
      pendingScans: 0
    });
    expect(result.scanStatuses.completed).toBe(1);
    expect(result.attentionRequiredArtifacts).toEqual([]);
    expect(result.wouldBlockArtifacts).toEqual([]);
  });

  it("formats python and docker artifacts with ecosystem-specific identities", async () => {
    const useCase = new GetDashboardMetricsUseCase(
      {
        search: vi.fn(async () => [
          {
            id: "py-1",
            catalogKey: "python:requests:2.32.3",
            identifier: { type: "python" as const, name: "requests", version: "2.32.3" },
            metadata: { python: { selectedKind: "wheel", selectedFile: "requests.whl" } }
          },
          {
            id: "docker-1",
            catalogKey: "docker:library/nginx:sha256:abc",
            identifier: { type: "docker" as const, name: "library/nginx", tag: "latest", digest: "sha256:abc" },
            metadata: { latestAnalysisSummary: { status: "completed" } }
          }
        ]),
        listLatestStates: vi.fn(async () => [
          {
            id: "py-1",
            catalogKey: "python:requests:2.32.3",
            type: "python",
            displayName: "requests 2.32.3 / wheel",
            requestedVersionOrTag: "2.32.3",
            resolvedVersionOrDigest: "requests.whl",
            metadataSummary: { ecosystem: "python", version: "2.32.3", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "review",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: "2.32.3",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "review", status: "review" }
          },
          {
            id: "docker-1",
            catalogKey: "docker:library/nginx:sha256:abc",
            type: "docker",
            displayName: "library/nginx:latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: "sha256:abc",
            metadataSummary: { ecosystem: "docker", version: "latest", immutableDigest: "sha256:abc" },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "blocked",
              topReasons: [],
              scanStatus: "completed",
              scanner: null,
              resolvedVersion: null,
              resolvedDigest: "sha256:abc",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "blocked", status: "blocked" }
          }
        ]),
        listWithLatestDecision: vi.fn(async () => [
          {
            artifact: {
              id: "py-1",
              catalogKey: "python:requests:2.32.3",
              identifier: { type: "python" as const, name: "requests", version: "2.32.3" },
              metadata: { python: { selectedKind: "wheel", selectedFile: "requests.whl" } }
            },
            decision: { effectiveStatus: "review", status: "review" }
          },
          {
            artifact: {
              id: "docker-1",
              catalogKey: "docker:library/nginx:sha256:abc",
              identifier: { type: "docker" as const, name: "library/nginx", tag: "latest", digest: "sha256:abc" },
              metadata: { latestAnalysisSummary: { status: "completed" } }
            },
            decision: { effectiveStatus: "blocked", status: "blocked" }
          }
        ]),
        searchPageWithLatestDecision: vi.fn(),
        searchPageLatestState: vi.fn(),
        findById: vi.fn(),
        save: vi.fn(),
        findByCatalogKey: vi.fn()
      } as never,
      {
        list: vi.fn(async () => [
          {
            id: "request-3",
            artifactId: "docker-1",
            requestedBy: "guest@gatekeeper.local",
            reason: "Need nginx",
            status: "approved",
            reviewedBy: "admin@gatekeeper.local"
          }
        ])
      } as never
    );

    const result = await useCase.execute();

    expect(result.recentRiskyArtifacts[0]?.name).toBe("requests 2.32.3 / wheel");
    expect(result.recentRiskyArtifacts[0]?.resolvedVersionOrDigest).toBe("requests.whl");
    expect(result.recentRiskyArtifacts[1]?.resolvedVersionOrDigest).toBe("sha256:abc");
    expect(result.recentRequests[0]?.artifact?.displayName).toBe("library/nginx:latest");
    expect(result.recentRequests[0]?.reviewedBy).toBe("admin@gatekeeper.local");
    expect(result.ecosystems).toEqual([
      { type: "npm", total: 0, risky: 0, blocked: 0, pendingScans: 0 },
      { type: "python", total: 1, risky: 1, blocked: 0, pendingScans: 1 },
      { type: "docker", total: 1, risky: 1, blocked: 1, pendingScans: 0 }
    ]);
    expect(result.scanStatuses).toEqual({
      pending: 1,
      completed: 1,
      unavailable: 0
    });
    expect(result.requests).toEqual({
      pending: 0,
      approved: 1,
      rejected: 0
    });
    expect(result.attentionRequiredArtifacts).toEqual([
      {
        id: "py-1",
        catalogKey: "python:requests:2.32.3",
        name: "requests 2.32.3 / wheel",
        type: "python",
        requestedVersionOrTag: "2.32.3",
        resolvedVersionOrDigest: "requests.whl",
        effectiveStatus: "review",
        scanStatus: "pending",
        wouldBlockInEnforce: false
      }
    ]);
    expect(result.wouldBlockArtifacts).toEqual([
      {
        id: "docker-1",
        catalogKey: "docker:library/nginx:sha256:abc",
        name: "library/nginx:latest",
        type: "docker",
        requestedVersionOrTag: "latest",
        resolvedVersionOrDigest: "sha256:abc",
        effectiveStatus: "blocked",
        scanStatus: "completed",
        wouldBlockInEnforce: true
      }
    ]);
  });

  it("uses pending-friendly references when docker digest and python file are missing", async () => {
    const useCase = new GetDashboardMetricsUseCase(
      {
        search: vi.fn(async () => [
          {
            id: "py-2",
            catalogKey: "python:demo",
            identifier: { type: "python" as const, name: "demo" },
            metadata: { python: {} }
          },
          {
            id: "docker-2",
            catalogKey: "docker:library/demo",
            identifier: { type: "docker" as const, name: "library/demo" },
            metadata: {}
          }
        ]),
        listLatestStates: vi.fn(async () => [
          {
            id: "py-2",
            catalogKey: "python:demo",
            type: "python",
            displayName: "demo latest / unresolved",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "python", version: "latest", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "warn",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "warn", status: "warn" }
          },
          {
            id: "docker-2",
            catalogKey: "docker:library/demo",
            type: "docker",
            displayName: "library/demo:latest",
            requestedVersionOrTag: "latest",
            resolvedVersionOrDigest: null,
            metadataSummary: { ecosystem: "docker", version: "latest", immutableDigest: null },
            analysisSummary: {
              source: "analysis-pending",
              effectiveStatus: "review",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: null,
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: { effectiveStatus: "review", status: "approved" }
          }
        ]),
        listWithLatestDecision: vi.fn(async () => [
          {
            artifact: {
              id: "py-2",
              catalogKey: "python:demo",
              identifier: { type: "python" as const, name: "demo" },
              metadata: { python: {} }
            },
            decision: { effectiveStatus: "warn", status: "warn" }
          },
          {
            artifact: {
              id: "docker-2",
              catalogKey: "docker:library/demo",
              identifier: { type: "docker" as const, name: "library/demo" },
              metadata: {}
            },
            decision: { effectiveStatus: "review", status: "approved" }
          }
        ]),
        searchPageWithLatestDecision: vi.fn(),
        searchPageLatestState: vi.fn(),
        findById: vi.fn(),
        save: vi.fn(),
        findByCatalogKey: vi.fn()
      } as never,
      { list: vi.fn(async () => []) } as never
    );

    const result = await useCase.execute();

    expect(result.recentRiskyArtifacts[0]?.resolvedVersionOrDigest).toBeNull();
    expect(result.recentRiskyArtifacts[1]?.requestedVersionOrTag).toBe("latest");
    expect(result.recentRiskyArtifacts[1]?.resolvedVersionOrDigest).toBeNull();
    expect(result.ecosystems).toEqual([
      { type: "npm", total: 0, risky: 0, blocked: 0, pendingScans: 0 },
      { type: "python", total: 1, risky: 1, blocked: 0, pendingScans: 1 },
      { type: "docker", total: 1, risky: 1, blocked: 0, pendingScans: 1 }
    ]);
    expect(result.attentionRequiredArtifacts).toEqual([
      {
        id: "py-2",
        catalogKey: "python:demo",
        name: "demo latest / unresolved",
        type: "python",
        requestedVersionOrTag: "latest",
        resolvedVersionOrDigest: null,
        effectiveStatus: "warn",
        scanStatus: "pending",
        wouldBlockInEnforce: false
      },
      {
        id: "docker-2",
        catalogKey: "docker:library/demo",
        name: "library/demo:latest",
        type: "docker",
        requestedVersionOrTag: "latest",
        resolvedVersionOrDigest: null,
        effectiveStatus: "review",
        scanStatus: "pending",
        wouldBlockInEnforce: false
      }
    ]);
    expect(result.wouldBlockArtifacts).toEqual([]);
  });
});
