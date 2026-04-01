import type { NpmRegistryPort } from "../ports/registry-ports.js";
import type { ResolveAndDecideNpmArtifactUseCase } from "./resolve-and-decide-npm-artifact-use-case.js";

export interface NpmPackumentVersionDto {
  name: string;
  version: string;
  dist: {
    tarball: string;
  };
}

export interface NpmPackumentDto {
  name: string;
  "dist-tags": Record<string, string>;
  versions: Record<string, NpmPackumentVersionDto>;
}

export class GetNpmPackumentUseCase {
  constructor(
    private readonly npmRegistry: NpmRegistryPort,
    private readonly resolveNpm: ResolveAndDecideNpmArtifactUseCase
  ) {}

  async execute(input: {
    packageName: string;
    registryBaseUrl: string;
    mode: "observation" | "warn" | "enforce";
  }): Promise<NpmPackumentDto> {
    const metadata = await this.npmRegistry.getPackageMetadata(input.packageName);
    const allowedVersions = await resolveAllowedVersions(
      this.resolveNpm,
      input.packageName,
      metadata.versions,
      input.mode
    );
    return {
      name: metadata.name,
      "dist-tags": buildDistTags(metadata, allowedVersions),
      versions: buildVersions(input.registryBaseUrl, metadata.name, allowedVersions)
    };
  }
}

const resolveAllowedVersions = async (
  resolveNpm: ResolveAndDecideNpmArtifactUseCase,
  packageName: string,
  versions: string[],
  mode: "observation" | "warn" | "enforce"
) => {
  const allowed = await Promise.all(versions.map((version) =>
    resolveAllowedVersion(resolveNpm, packageName, version, mode)
  ));

  return allowed
    .filter(({ version, result }) => isInstallableVersion(version, result))
    .map(({ version }) => version)
    .sort(compareSemverDescending);
};

const resolveAllowedVersion = async (
  resolveNpm: ResolveAndDecideNpmArtifactUseCase,
  packageName: string,
  version: string,
  mode: "observation" | "warn" | "enforce"
) => ({
  version,
  result: await resolveNpm.execute({
    packageName,
    requestedRange: version,
    mode
  })
});

const isInstallableVersion = (
  version: string,
  result: Awaited<ReturnType<ResolveAndDecideNpmArtifactUseCase["execute"]>>
) => Boolean(
  result.decision &&
  result.resolution &&
  result.resolution.resolvedVersion === version &&
  result.decision.effectiveStatus !== "blocked"
);

const buildDistTags = (
  metadata: { latest: string; distTags?: Record<string, string> },
  allowedVersions: string[]
) => {
  if (allowedVersions.length === 0) return {};
  const original = metadata.distTags ?? { latest: metadata.latest };
  const filtered = Object.fromEntries(
    Object.entries(original).filter(([, version]) => allowedVersions.includes(version))
  );
  return {
    ...filtered,
    latest: filtered.latest ?? allowedVersions[0]
  };
};

const buildVersions = (
  registryBaseUrl: string,
  packageName: string,
  versions: string[]
) => Object.fromEntries(versions.map((version) => [
  version,
  {
    name: packageName,
    version,
    dist: {
      tarball: buildTarballUrl(registryBaseUrl, packageName, version)
    }
  }
]));

const buildTarballUrl = (
  registryBaseUrl: string,
  packageName: string,
  version: string
) => `${trimTrailingSlash(registryBaseUrl)}/npm/${encodeURIComponent(packageName)}/-/${encodeURIComponent(toTarballName(packageName, version))}`;

const trimTrailingSlash = (value: string) => value.endsWith("/") ? value.slice(0, -1) : value;

export const toTarballName = (packageName: string, version: string) =>
  `${tarballBaseName(packageName)}-${version}.tgz`;

const tarballBaseName = (packageName: string) => packageName.split("/").at(-1) ?? packageName;

const compareSemverDescending = (left: string, right: string) => {
  const parsedLeft = parseSemver(left);
  const parsedRight = parseSemver(right);
  if (!parsedLeft || !parsedRight) return right.localeCompare(left);
  if (parsedLeft[0] !== parsedRight[0]) return parsedRight[0] - parsedLeft[0];
  if (parsedLeft[1] !== parsedRight[1]) return parsedRight[1] - parsedLeft[1];
  return parsedRight[2] - parsedLeft[2];
};

const parseSemver = (value: string) => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (!match) return null;
  return match.slice(1).map(Number) as [number, number, number];
};
