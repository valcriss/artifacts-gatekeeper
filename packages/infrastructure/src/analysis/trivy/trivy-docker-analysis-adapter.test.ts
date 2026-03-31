import { describe, expect, it, vi } from "vitest";
import { TrivyDockerAnalysisAdapter } from "./trivy-docker-analysis-adapter.js";

describe("TrivyDockerAnalysisAdapter", () => {
  it("returns a structured docker analysis summary", async () => {
    const runCommand = vi.fn(async () => ({
      stdout: JSON.stringify(trivyReport("CRITICAL", "HIGH")),
      stderr: ""
    }));
    const adapter = new TrivyDockerAnalysisAdapter("https://harbor.internal.local", { runCommand });

    const result = await adapter.analyze({
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:docker",
      mediaType: "application/vnd.oci.image.manifest.v1+json"
    });

    expect(result.status).toBe("completed");
    expect(result.resolvedDigest).toBe("sha256:docker");
    expect(result.vulnerabilities.critical).toBe(1);
    expect(result.manifestKind).toBe("manifest");
    expect(result.manifestCount).toBe(1);
  });

  it("returns an unavailable summary on timeout", async () => {
    const runCommand = vi.fn(async () => {
      throw new Error("timed out while running trivy");
    });
    const adapter = new TrivyDockerAnalysisAdapter("https://harbor.internal.local", { runCommand });

    const result = await adapter.analyze({
      repository: "library/nginx",
      tag: "latest",
      digest: "sha256:docker"
    });

    expect(result.status).toBe("unavailable");
    expect(result.unavailableReason).toContain("timed out");
    expect(result.manifestKind).toBe("unknown");
  });
});

const trivyReport = (...severities: string[]) => ({
  Results: [{ Vulnerabilities: severities.map((Severity, index) => ({ Severity, VulnerabilityID: `CVE-${index}` })) }]
});
