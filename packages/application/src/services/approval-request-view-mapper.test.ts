import { describe, expect, it } from "vitest";
import { toApprovalRequestViewDto } from "./approval-request-view-mapper.js";

const request = {
  id: "request-1",
  artifactId: "artifact-1",
  requestedBy: "guest@gatekeeper.local",
  reason: "Need access",
  status: "pending"
} as const;

describe("toApprovalRequestViewDto", () => {
  it("maps persisted latest-state references directly", () => {
    const result = toApprovalRequestViewDto(request, {
      id: "artifact-1",
      catalogKey: "npm:lodash:4.17.21",
      type: "npm",
      identifier: { type: "npm", name: "lodash", version: "4.17.21" },
      displayName: "lodash@4.17.21",
      requestedVersionOrTag: "4.17.21",
      resolvedVersionOrDigest: "4.17.21",
      metadataSummary: { ecosystem: "npm", version: "4.17.21", immutableDigest: null },
      analysisSummary: {
        source: "analysis",
        effectiveStatus: "approved",
        topReasons: [],
        scanStatus: "completed",
        scanner: "trivy",
        resolvedVersion: "4.17.21",
        vulnerabilities: null,
        unavailableReason: null,
        quarantined: false
      },
      decision: null
    });

    expect(result.artifact?.displayName).toBe("lodash@4.17.21");
    expect(result.artifact?.effectiveStatus).toBe("unknown");
    expect(result.artifact?.scanStatus).toBe("completed");
  });

  it("falls back to the requested reference when a projected latest state has no resolved reference yet", () => {
    const result = toApprovalRequestViewDto(request, {
      id: "artifact-1",
      catalogKey: "docker:library/nginx",
      type: "docker",
      identifier: { type: "docker", name: "library/nginx", tag: "latest" },
      displayName: "library/nginx:latest",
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
        resolvedDigest: null,
        vulnerabilities: null,
        unavailableReason: null,
        quarantined: false
      },
      decision: null
    });

    expect(result.artifact?.requestedVersionOrTag).toBe("latest");
    expect(result.artifact?.resolvedVersionOrDigest).toBeNull();
    expect(result.artifact?.scanStatus).toBe("pending");
  });

  it("maps plain domain artifacts into fallback references", () => {
    const result = toApprovalRequestViewDto(request, {
      id: "artifact-1",
      catalogKey: "docker:library/nginx:sha256:abc",
      identifier: {
        type: "docker",
        name: "library/nginx",
        tag: "stable",
        digest: "sha256:abc"
      },
      metadata: {}
    });

    expect(result.artifact?.displayName).toBe("library/nginx:stable");
    expect(result.artifact?.resolvedVersionOrDigest).toBe("sha256:abc");
    expect(result.artifact?.effectiveStatus).toBe("unknown");
    expect(result.artifact?.scanStatus).toBe("pending");
  });

  it("falls back to a latest-like request for plain artifacts without a resolved reference", () => {
    const result = toApprovalRequestViewDto(request, {
      id: "artifact-2",
      catalogKey: "python:demo",
      identifier: {
        type: "python",
        name: "demo"
      },
      metadata: {
        python: {}
      }
    });

    expect(result.artifact?.displayName).toBe("demo latest / unresolved");
    expect(result.artifact?.requestedVersionOrTag).toBe("latest");
    expect(result.artifact?.resolvedVersionOrDigest).toBe("latest");
  });

  it("returns a null artifact reference when the artifact is unavailable", () => {
    const result = toApprovalRequestViewDto(request, undefined);
    expect(result.artifact).toBeNull();
  });
});
