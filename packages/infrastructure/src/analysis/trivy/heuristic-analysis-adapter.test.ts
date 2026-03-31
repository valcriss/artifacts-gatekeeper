import { describe, expect, it, vi } from "vitest";
import { TrivyNexusAnalysisAdapter } from "./heuristic-analysis-adapter.js";

const npmRegistry = {
  getPackageMetadata: vi.fn(async () => ({
    name: "lodash",
    versions: ["4.17.21"],
    latest: "4.17.21",
    quarantinedVersions: [],
    versionDetails: {
      "4.17.21": { tarballUrl: "https://nexus.local/lodash/-/lodash-4.17.21.tgz" }
    }
  })),
  downloadPackageVersion: vi.fn(async () => ({
    content: new TextEncoder().encode("archive"),
    sourceUrl: "https://nexus.local/lodash/-/lodash-4.17.21.tgz"
  }))
};

describe("TrivyNexusAnalysisAdapter", () => {
  it("returns a structured trivy-based analysis", async () => {
    const runCommand = vi.fn(async (command: string) => {
      if (command === "tar") return { stdout: "", stderr: "" };
      return { stdout: JSON.stringify(trivyReport("CRITICAL", "HIGH")), stderr: "" };
    });
    const adapter = new TrivyNexusAnalysisAdapter(npmRegistry as never, { runCommand });

    const result = await adapter.analyze({ type: "npm", name: "lodash", version: "4.17.21" });

    expect(result.analysisSummary?.status).toBe("completed");
    expect(result.analysisSummary?.vulnerabilities.critical).toBe(1);
    expect(result.vulnerabilities).toBeGreaterThan(0);
    expect(result.reasons[0]?.code).toBe("critical-vulnerability");
  });

  it("returns an explicit unavailable analysis when trivy is disabled", async () => {
    const adapter = new TrivyNexusAnalysisAdapter(npmRegistry as never, { enabled: false });

    const result = await adapter.analyze({ type: "npm", name: "lodash", version: "4.17.21" });

    expect(result.analysisSummary?.status).toBe("unavailable");
    expect(result.analysisSummary?.unavailableReason).toBe("disabled");
    expect(result.reasons[0]?.code).toBe("scan-unavailable");
  });

  it("returns an explicit unavailable analysis on timeout", async () => {
    const runCommand = vi.fn(async (command: string) => {
      if (command === "tar") return { stdout: "", stderr: "" };
      throw new Error("timed out while running trivy");
    });
    const adapter = new TrivyNexusAnalysisAdapter(npmRegistry as never, { runCommand });

    const result = await adapter.analyze({ type: "npm", name: "lodash", version: "4.17.21" });

    expect(result.analysisSummary?.unavailableReason).toBe("timeout");
    expect(result.reasons[0]?.message).toContain("timed out");
  });
});

const trivyReport = (...severities: string[]) => ({
  Results: [{ Vulnerabilities: severities.map((Severity, index) => ({ Severity, VulnerabilityID: `CVE-${index}` })) }]
});
