import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type {
  AnalysisSummary,
  ArtifactAnalysisInput,
  ArtifactAnalysisPort,
  NpmPackageMetadata,
  NpmRegistryPort
} from "@gatekeeper/application";

const execFileAsync = promisify(execFile);

interface CommandResult {
  stdout: string;
  stderr: string;
}

interface TrivyReport {
  Results?: Array<{
    Vulnerabilities?: Array<{ Severity?: string }>;
  }>;
}

interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

interface AnalysisOptions {
  enabled?: boolean;
  timeoutMs?: number;
  binaryPath?: string;
  severities?: string[];
  runCommand?: (command: string, args: string[], timeoutMs?: number) => Promise<CommandResult>;
}

interface PreparedContext {
  tempDir: string;
  scanDir: string;
  version: string;
  metadata: NpmPackageMetadata;
}

export class TrivyNexusAnalysisAdapter implements ArtifactAnalysisPort {
  private readonly enabled: boolean;
  private readonly timeoutMs: number;
  private readonly binaryPath: string;
  private readonly severities: string[];
  private readonly runCommand: (command: string, args: string[], timeoutMs?: number) => Promise<CommandResult>;

  constructor(
    private readonly npmRegistry?: NpmRegistryPort,
    options: AnalysisOptions = {}
  ) {
    this.enabled = options.enabled ?? readBoolean("TRIVY_ENABLED", true);
    this.timeoutMs = options.timeoutMs ?? readNumber("TRIVY_TIMEOUT_SECONDS", 30) * 1000;
    this.binaryPath = options.binaryPath ?? process.env.TRIVY_BINARY_PATH ?? "trivy";
    this.severities = options.severities ?? readSeverities();
    this.runCommand = options.runCommand ?? runCommand;
  }

  async analyze(identifier: { type: string; name: string; version?: string }) {
    logAnalysis("analysis.start", identifier);
    if (!this.enabled) return unavailableAnalysis(identifier, "disabled");
    if (identifier.type !== "npm" || !this.npmRegistry) {
      return unavailableAnalysis(identifier, "unsupported");
    }
    let context: PreparedContext | undefined;
    try {
      context = await this.prepareContext(identifier.name, identifier.version);
      const report = await this.scanPackage(context.scanDir);
      return completedAnalysis(identifier, context, report);
    } catch (error) {
      return unavailableAnalysis(identifier, classifyError(error), errorMessage(error));
    } finally {
      await cleanup(context?.tempDir);
    }
  }

  private async prepareContext(packageName: string, requestedVersion?: string): Promise<PreparedContext> {
    const metadata = await this.npmRegistry!.getPackageMetadata(packageName);
    const version = requestedVersion ?? metadata.latest;
    if (!version) throw new Error("Package version could not be resolved");
    const tarball = await this.npmRegistry!.downloadPackageVersion(packageName, version);
    const tempDir = await mkdtemp(join(tmpdir(), "gatekeeper-trivy-"));
    const archivePath = join(tempDir, `${randomUUID()}.tgz`);
    const scanDir = join(tempDir, "package");
    await mkdir(scanDir, { recursive: true });
    await writeFile(archivePath, tarball.content);
    await this.runCommand("tar", ["-xzf", archivePath, "-C", scanDir]);
    return { tempDir, scanDir, version, metadata };
  }

  private async scanPackage(scanDir: string) {
    const args = buildTrivyArgs(this.severities, scanDir);
    const result = await this.runCommand(this.binaryPath, args, this.timeoutMs);
    return JSON.parse(result.stdout) as TrivyReport;
  }
}

export { TrivyNexusAnalysisAdapter as HeuristicAnalysisAdapter };

const runCommand = (command: string, args: string[], timeoutMs?: number) =>
  execFileAsync(command, args, { timeout: timeoutMs });

const buildTrivyArgs = (severities: string[], scanDir: string) => [
  "fs",
  "--quiet",
  "--format",
  "json",
  "--scanners",
  "vuln",
  "--severity",
  severities.join(","),
  scanDir
];

const completedAnalysis = (
  identifier: { type: string; name: string; version?: string },
  context: PreparedContext,
  report: TrivyReport
): ArtifactAnalysisInput => {
  const counts = countSeverities(report);
  const quarantined = isQuarantined(context.metadata, context.version);
  const summary = buildCompletedSummary(context.version, counts, quarantined);
  logAnalysis("analysis.end", { ...identifier, version: context.version, source: summary.source });
  return {
    ...buildRiskScores(context.metadata, context.version, counts, quarantined),
    malicious: false,
    quarantined,
    analysisSummary: summary,
    reasons: buildReasons(identifier.name, context.version, counts, quarantined)
  };
};

const unavailableAnalysis = (
  identifier: { name: string; version?: string },
  reason: string,
  detail = "Scan unavailable"
): ArtifactAnalysisInput => {
  logAnalysis("analysis.error", { ...identifier, reason, detail });
  return {
    vulnerabilities: 35,
    supplyChain: 45,
    provenance: 30,
    freshness: 10,
    maintenance: 15,
    reputation: 10,
    hygiene: 20,
    malicious: false,
    quarantined: false,
    analysisSummary: buildUnavailableSummary(identifier.version, reason),
    reasons: [{ code: "scan-unavailable", message: `${identifier.name}@${identifier.version ?? "latest"} could not be scanned: ${detail}`, blocking: false }]
  };
};

const buildCompletedSummary = (
  version: string,
  counts: SeverityCounts,
  quarantined: boolean
): AnalysisSummary => ({
  status: "completed",
  scanner: "trivy",
  source: "trivy",
  resolvedVersion: version,
  vulnerabilities: counts,
  quarantined
});

const buildUnavailableSummary = (version: string | undefined, reason: string): AnalysisSummary => ({
  status: "unavailable",
  scanner: "trivy",
  source: "trivy",
  resolvedVersion: version,
  vulnerabilities: emptyCounts(),
  quarantined: false,
  unavailableReason: reason
});

const buildRiskScores = (
  metadata: NpmPackageMetadata,
  version: string,
  counts: SeverityCounts,
  quarantined: boolean
) => ({
  vulnerabilities: vulnerabilityScore(counts),
  supplyChain: supplyChainScore(counts, quarantined),
  provenance: provenanceScore(quarantined),
  freshness: freshnessScore(metadata, version),
  maintenance: maintenanceScore(metadata),
  reputation: reputationScore(metadata),
  hygiene: hygieneScore(metadata, counts)
});

const countSeverities = (report: TrivyReport) =>
  (report.Results ?? []).reduce(
    (counts, result) => accumulateSeverities(counts, result.Vulnerabilities ?? []),
    emptyCounts()
  );

const emptyCounts = (): SeverityCounts => ({ critical: 0, high: 0, medium: 0, low: 0 });

const accumulateSeverities = (
  counts: SeverityCounts,
  vulnerabilities: Array<{ Severity?: string }>
) => {
  vulnerabilities.forEach((item) => incrementCount(counts, item.Severity));
  return counts;
};

const incrementCount = (counts: SeverityCounts, severity?: string) => {
  if (severity === "CRITICAL") counts.critical += 1;
  if (severity === "HIGH") counts.high += 1;
  if (severity === "MEDIUM") counts.medium += 1;
  if (severity === "LOW") counts.low += 1;
};

const vulnerabilityScore = (counts: SeverityCounts) =>
  clamp(counts.critical * 40 + counts.high * 18 + counts.medium * 8 + counts.low * 3);

const supplyChainScore = (counts: SeverityCounts, quarantined: boolean) =>
  clamp((quarantined ? 60 : 10) + counts.critical * 8 + counts.high * 4);

const provenanceScore = (quarantined: boolean) => (quarantined ? 80 : 10);

const freshnessScore = (metadata: NpmPackageMetadata, version: string) =>
  clamp(freshnessPenalty(daysSincePublished(metadata, version)));

const freshnessPenalty = (days?: number) => {
  if (days === undefined) return 15;
  if (days < 3) return 60;
  if (days < 14) return 35;
  if (days > 365) return 20;
  return 10;
};

const maintenanceScore = (metadata: NpmPackageMetadata) => {
  const ages = metadata.versions.map((version) => daysSincePublished(metadata, version)).filter(isNumber);
  const newest = ages.sort((left, right) => left - right)[0];
  if (newest === undefined) return 20;
  if (newest > 365) return 55;
  if (newest > 180) return 35;
  return 10;
};

const reputationScore = (metadata: NpmPackageMetadata) => {
  const usage = metadata.internalUsage ?? 0;
  if (usage >= 100) return 5;
  if (usage >= 20) return 10;
  if (usage > 0) return 15;
  return 25;
};

const hygieneScore = (metadata: NpmPackageMetadata, counts: SeverityCounts) =>
  clamp(metadataPenalty(metadata) + counts.high * 6 + counts.medium * 4 + counts.low * 2);

const metadataPenalty = (metadata: NpmPackageMetadata) => {
  const available = Object.values(metadata.versionDetails ?? {}).filter((entry) => Boolean(entry.tarballUrl)).length;
  if (!metadata.versionDetails || available === 0) return 25;
  if (available < metadata.versions.length) return 15;
  return 5;
};

const buildReasons = (
  name: string,
  version: string,
  counts: SeverityCounts,
  quarantined: boolean
) => {
  const reasons = [];
  if (counts.critical > 0) reasons.push(criticalReason(name, version, counts.critical));
  if (counts.high > 0) reasons.push(highReason(name, version, counts.high));
  if (quarantined) reasons.push(quarantineReason(name, version));
  if (reasons.length) return reasons;
  return [{ code: "trivy-clean", message: `${name}@${version} scanned without high findings`, blocking: false }];
};

const criticalReason = (name: string, version: string, count: number) => ({
  code: "critical-vulnerability",
  message: `${name}@${version} has ${count} critical vulnerabilities`,
  blocking: true
});

const highReason = (name: string, version: string, count: number) => ({
  code: "high-vulnerability",
  message: `${name}@${version} has ${count} high vulnerabilities`,
  blocking: false
});

const quarantineReason = (name: string, version: string) => ({
  code: "quarantined-artifact",
  message: `${name}@${version} is flagged as quarantined upstream`,
  blocking: true
});

const daysSincePublished = (metadata: NpmPackageMetadata, version: string) => {
  const publishedAt = metadata.versionDetails?.[version]?.publishedAt;
  if (!publishedAt) return undefined;
  const diff = Date.now() - new Date(publishedAt).getTime();
  return Math.max(0, Math.floor(diff / 86400000));
};

const isQuarantined = (metadata: NpmPackageMetadata, version: string) =>
  (metadata.quarantinedVersions ?? []).includes(version);

const readBoolean = (name: string, fallback: boolean) => {
  const value = process.env[name];
  if (!value) return fallback;
  return value !== "false";
};

const readNumber = (name: string, fallback: number) => Number(process.env[name] ?? `${fallback}`);

const readSeverities = () => (process.env.TRIVY_SEVERITIES ?? "CRITICAL,HIGH,MEDIUM").split(",");

const classifyError = (error: unknown) => {
  if (!(error instanceof Error)) return "failed";
  if ("code" in error && error.code === "ETIMEDOUT") return "timeout";
  if (/timed out/i.test(error.message)) return "timeout";
  return "failed";
};

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Unknown scan failure");

const cleanup = (tempDir?: string) => (tempDir ? rm(tempDir, { recursive: true, force: true }) : Promise.resolve());

const isNumber = (value: number | undefined): value is number => typeof value === "number";

const clamp = (value: number) => Math.max(0, Math.min(value, 100));

const logAnalysis = (event: string, payload: Record<string, unknown>) => {
  console.info(JSON.stringify({ scope: "analysis", event, ...payload }));
};
