import semver from "semver";
import type { ResolvedArtifact } from "../artifact/types.js";

const orderedVersions = (versions: string[]) =>
  [...versions].sort((left, right) => semver.rcompare(left, right));

const resolvePinned = (versions: string[], requested: string) =>
  versions.includes(requested) ? requested : null;

const resolveCompatible = (versions: string[], requested: string) =>
  semver.maxSatisfying(versions, requested);

export const resolveNpmVersion = (
  packageName: string,
  versions: string[],
  latest: string,
  requestedRange?: string
): ResolvedArtifact | null =>
  requestedRange
    ? resolveRequestedRange(packageName, orderedVersions(versions), requestedRange)
    : { packageName, resolvedVersion: latest, strategy: "latest" };

const resolveRequestedRange = (
  packageName: string,
  versions: string[],
  requestedRange: string
): ResolvedArtifact | null => {
  const pinned = resolvePinned(versions, requestedRange);
  if (pinned) return withStrategy(packageName, requestedRange, pinned, "pinned");
  const compatible = resolveCompatible(versions, requestedRange);
  return compatible ? withStrategy(packageName, requestedRange, compatible, "compatible") : null;
};

const withStrategy = (
  packageName: string,
  requestedRange: string,
  resolvedVersion: string,
  strategy: "pinned" | "compatible"
): ResolvedArtifact => ({ packageName, requestedRange, resolvedVersion, strategy });
