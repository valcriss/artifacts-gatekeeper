import type { DownloadedArtifact, NpmRegistryPort } from "../ports/registry-ports.js";
import type { ResolveAndDecideNpmArtifactUseCase } from "./resolve-and-decide-npm-artifact-use-case.js";

export interface ApprovedNpmTarballResult {
  kind: "allowed";
  packageName: string;
  version: string;
  artifact: DownloadedArtifact;
}

export interface BlockedNpmTarballResult {
  kind: "blocked";
  packageName: string;
  version: string;
  artifactId: string | null;
  decision: NonNullable<Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>["decision"]>;
}

export interface MissingNpmTarballResult {
  kind: "missing";
  packageName: string;
  version: string;
}

export type DownloadNpmTarballResult =
  | ApprovedNpmTarballResult
  | BlockedNpmTarballResult
  | MissingNpmTarballResult;

export class DownloadApprovedNpmTarballUseCase {
  constructor(
    private readonly resolveNpm: ResolveAndDecideNpmArtifactUseCase,
    private readonly npmRegistry: NpmRegistryPort
  ) {}

  async execute(input: {
    packageName: string;
    version: string;
    mode: "observation" | "warn" | "enforce";
  }): Promise<DownloadNpmTarballResult> {
    const resolution = await this.resolveRequestedVersion(input);
    if (!resolution.decision || !resolution.resolution || resolution.resolution.resolvedVersion !== input.version) {
      return missingResult(input.packageName, input.version);
    }
    if (resolution.decision.effectiveStatus === "blocked") {
      return blockedResult(input, resolution);
    }
    return allowedResult(
      input.packageName,
      input.version,
      await this.npmRegistry.downloadPackageVersion(input.packageName, input.version)
    );
  }

  private resolveRequestedVersion(input: {
    packageName: string;
    version: string;
    mode: "observation" | "warn" | "enforce";
  }) {
    return this.resolveNpm.execute({
      packageName: input.packageName,
      requestedRange: input.version,
      mode: input.mode,
      eagerAnalysis: true
    });
  }
}

const allowedResult = (
  packageName: string,
  version: string,
  artifact: DownloadedArtifact
): ApprovedNpmTarballResult => ({
  kind: "allowed",
  packageName,
  version,
  artifact
});

const blockedResult = (
  input: { packageName: string; version: string },
  resolution: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
): BlockedNpmTarballResult => ({
  kind: "blocked",
  packageName: input.packageName,
  version: input.version,
  artifactId: resolution.artifactId,
  decision: resolution.decision!
});

const missingResult = (packageName: string, version: string): MissingNpmTarballResult => ({
  kind: "missing",
  packageName,
  version
});
