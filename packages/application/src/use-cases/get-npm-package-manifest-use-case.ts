import type { ArtifactDecision } from "@gatekeeper/domain";
import type { ResolveAndDecideNpmArtifactUseCase } from "./resolve-and-decide-npm-artifact-use-case.js";
import { toTarballName } from "./get-npm-packument-use-case.js";

export interface NpmPackageManifestDto {
  name: string;
  version: string;
  dist: {
    tarball: string;
  };
}

export interface BlockedNpmManifestResult {
  kind: "blocked";
  packageName: string;
  requestedRange: string;
  artifactId: string | null;
  decision: NonNullable<ArtifactDecision>;
}

export interface MissingNpmManifestResult {
  kind: "missing";
}

export interface AllowedNpmManifestResult {
  kind: "allowed";
  manifest: NpmPackageManifestDto;
}

export type GetNpmPackageManifestResult =
  | AllowedNpmManifestResult
  | BlockedNpmManifestResult
  | MissingNpmManifestResult;

export class GetNpmPackageManifestUseCase {
  constructor(private readonly resolveNpm: ResolveAndDecideNpmArtifactUseCase) {}

  async execute(input: {
    packageName: string;
    requestedRange: string;
    registryBaseUrl: string;
    mode: "observation" | "warn" | "enforce";
  }): Promise<GetNpmPackageManifestResult> {
    const result = await this.resolveRequestedRange(input);
    if (!result.resolution || !result.decision) return { kind: "missing" };
    if (isExplicitBlockedExactRequest(input.requestedRange, result)) {
      return toBlockedResult(input.packageName, input.requestedRange, result);
    }
    return toAllowedResult(input.packageName, input.registryBaseUrl, result);
  }

  private resolveRequestedRange(input: {
    packageName: string;
    requestedRange: string;
    mode: "observation" | "warn" | "enforce";
  }) {
    return this.resolveNpm.execute({
      packageName: input.packageName,
      requestedRange: input.requestedRange,
      mode: input.mode
    });
  }
}

const isExplicitBlockedExactRequest = (
  requestedRange: string,
  result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
) => result.decision?.effectiveStatus === "blocked" && result.resolution?.resolvedVersion === requestedRange;

const buildTarballUrl = (
  registryBaseUrl: string,
  packageName: string,
  version: string
) => `${trimTrailingSlash(registryBaseUrl)}/npm/${encodeURIComponent(packageName)}/-/${encodeURIComponent(toTarballName(packageName, version))}`;

const trimTrailingSlash = (value: string) => value.endsWith("/") ? value.slice(0, -1) : value;

const toBlockedResult = (
  packageName: string,
  requestedRange: string,
  result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
): BlockedNpmManifestResult => ({
  kind: "blocked",
  packageName,
  requestedRange,
  artifactId: result.artifactId,
  decision: result.decision as ArtifactDecision
});

const toAllowedResult = (
  packageName: string,
  registryBaseUrl: string,
  result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
): AllowedNpmManifestResult => ({
  kind: "allowed",
  manifest: {
    name: result.resolution!.packageName,
    version: result.resolution!.resolvedVersion,
    dist: {
      tarball: buildTarballUrl(
        registryBaseUrl,
        packageName,
        result.resolution!.resolvedVersion
      )
    }
  }
});
