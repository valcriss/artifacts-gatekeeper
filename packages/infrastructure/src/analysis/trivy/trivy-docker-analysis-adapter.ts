import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AnalysisSummary, DockerArtifactAnalysisPort } from "@gatekeeper/application";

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

interface DockerAnalysisOptions {
  enabled?: boolean;
  timeoutMs?: number;
  binaryPath?: string;
  severities?: string[];
  username?: string;
  password?: string;
  runCommand?: (command: string, args: string[], timeoutMs?: number) => Promise<CommandResult>;
}

interface DockerAnalyzeInput {
  repository: string;
  tag: string;
  digest: string;
  mediaType?: string;
  manifestKind?: AnalysisSummary["manifestKind"];
  manifestCount?: number;
  platformCount?: number;
}

export class TrivyDockerAnalysisAdapter implements DockerArtifactAnalysisPort {
  private readonly enabled: boolean;
  private readonly timeoutMs: number;
  private readonly binaryPath: string;
  private readonly severities: string[];
  private readonly runCommand: (command: string, args: string[], timeoutMs?: number) => Promise<CommandResult>;

  constructor(
    private readonly registryUrl: string,
    private readonly options: DockerAnalysisOptions = {}
  ) {
    this.enabled = options.enabled ?? readBoolean("TRIVY_ENABLED", true);
    this.timeoutMs = options.timeoutMs ?? readNumber("TRIVY_TIMEOUT_SECONDS", 30) * 1000;
    this.binaryPath = options.binaryPath ?? process.env.TRIVY_BINARY_PATH ?? "trivy";
    this.severities = options.severities ?? readSeverities();
    this.runCommand = options.runCommand ?? runCommand;
  }

  async analyze(input: DockerAnalyzeInput) {
    logScan("analysis.start", input);
    if (!this.enabled) return unavailableSummary(input, "disabled");
    return this.scanWithFallback(input);
  }

  private async scanDigest(input: { repository: string; digest: string }) {
    const args = buildTrivyArgs(this.registryUrl, input, this.options, this.severities);
    const result = await this.runCommand(this.binaryPath, args, this.timeoutMs);
    return JSON.parse(result.stdout) as TrivyReport;
  }

  private async scanWithFallback(input: DockerAnalyzeInput) {
    try {
      return await this.completedAnalysis(input);
    } catch (error) {
      return this.unavailableAnalysis(input, error);
    }
  }

  private async completedAnalysis(input: DockerAnalyzeInput) {
    const report = await this.scanDigest(input);
    const summary = completedSummary(input, countSeverities(report));
    logScan("analysis.end", { ...input, scanStatus: summary.status });
    return summary;
  }

  private unavailableAnalysis(input: DockerAnalyzeInput, error: unknown) {
    const summary = unavailableSummary(input, classifyError(error), errorMessage(error));
    logScan("analysis.error", { ...input, reason: summary.unavailableReason });
    return summary;
  }
}

const buildTrivyArgs = (
  registryUrl: string,
  input: { repository: string; digest: string },
  options: DockerAnalysisOptions,
  severities: string[]
) => {
  const args = ["image", "--quiet", "--format", "json", "--severity", severities.join(",")];
  if (options.username) args.push("--username", options.username);
  if (options.password) args.push("--password", options.password);
  args.push(digestReference(registryUrl, input.repository, input.digest));
  return args;
};

const digestReference = (registryUrl: string, repository: string, digest: string) => {
  const host = new URL(registryUrl).host;
  return `${host}/${repository}@${digest}`;
};

const countSeverities = (report: TrivyReport) =>
  (report.Results ?? []).reduce((counts, result) => addSeverities(counts, result.Vulnerabilities ?? []), emptyCounts());

const addSeverities = (counts: SeverityCounts, items: Array<{ Severity?: string }>) => {
  items.forEach((item) => incrementCount(counts, item.Severity));
  return counts;
};

const incrementCount = (counts: SeverityCounts, severity?: string) => {
  if (severity === "CRITICAL") counts.critical += 1;
  if (severity === "HIGH") counts.high += 1;
  if (severity === "MEDIUM") counts.medium += 1;
  if (severity === "LOW") counts.low += 1;
};

const completedSummary = (input: DockerAnalyzeInput, vulnerabilities: SeverityCounts): AnalysisSummary => ({
  status: "completed",
  scanner: "trivy",
  source: "trivy",
  resolvedDigest: input.digest,
  mediaType: input.mediaType,
  ...ociSummary(input),
  vulnerabilities,
  quarantined: false
});

const unavailableSummary = (
  input: DockerAnalyzeInput,
  reason: string,
  detail = reason
): AnalysisSummary => ({
  status: "unavailable",
  scanner: "trivy",
  source: "trivy",
  resolvedDigest: input.digest,
  mediaType: input.mediaType,
  ...ociSummary(input),
  vulnerabilities: emptyCounts(),
  quarantined: false,
  unavailableReason: detail || reason
});

const emptyCounts = (): SeverityCounts => ({ critical: 0, high: 0, medium: 0, low: 0 });
const runCommand = (command: string, args: string[], timeoutMs?: number) => execFileAsync(command, args, { timeout: timeoutMs });
const readBoolean = (name: string, fallback: boolean) => (process.env[name] ? process.env[name] !== "false" : fallback);
const readNumber = (name: string, fallback: number) => Number(process.env[name] ?? `${fallback}`);
const readSeverities = () => (process.env.TRIVY_SEVERITIES ?? "CRITICAL,HIGH,MEDIUM").split(",");

const classifyError = (error: unknown) => {
  if (!(error instanceof Error)) return "failed";
  if ("code" in error && error.code === "ETIMEDOUT") return "timeout";
  return /timed out/i.test(error.message) ? "timeout" : "failed";
};

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Unknown scan failure");

const ociSummary = (input: DockerAnalyzeInput) => ({
  manifestKind: input.manifestKind ?? manifestKind(input.mediaType),
  manifestCount: input.manifestCount ?? fallbackManifestCount(input.mediaType),
  platformCount: input.platformCount ?? fallbackManifestCount(input.mediaType)
});

const manifestKind = (mediaType?: string): AnalysisSummary["manifestKind"] => {
  if (!mediaType) return "unknown";
  if (mediaType.includes("manifest.list") || mediaType.includes(".image.index.")) return "index";
  if (mediaType.includes("manifest")) return "manifest";
  return "unknown";
};

const fallbackManifestCount = (mediaType?: string) => (manifestKind(mediaType) === "manifest" ? 1 : 0);

const logScan = (event: string, payload: object) => {
  console.info(JSON.stringify({ scope: "analysis", event, ecosystem: "docker", ...payload }));
};
