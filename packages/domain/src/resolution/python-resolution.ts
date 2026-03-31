import type { ArtifactFile, ResolvedArtifact } from "../artifact/types.js";

interface PythonResolutionOptions {
  pythonVersion?: string;
  platform?: string;
  allowSourceDistributions?: boolean;
}

export const resolvePythonArtifact = (
  packageName: string,
  version: string,
  files: ArtifactFile[],
  options: PythonResolutionOptions = {}
): ResolvedArtifact | null => {
  const compatible = files.filter((file) => isCompatibleFile(file, options));
  const wheel = compatible.find((file) => file.kind === "wheel");
  if (wheel) return resolvedArtifact(packageName, version, wheel, "Selected compatible wheel");
  if (options.allowSourceDistributions === false) return null;
  const sdist = compatible.find((file) => file.kind === "sdist");
  return sdist ? resolvedArtifact(packageName, version, sdist, "Selected compatible source distribution") : null;
};

const resolvedArtifact = (
  packageName: string,
  version: string,
  file: ArtifactFile,
  explanation: string
): ResolvedArtifact => ({
  packageName,
  resolvedVersion: version,
  strategy: "compatible",
  explanation,
  file
});

const isCompatibleFile = (file: ArtifactFile, options: PythonResolutionOptions) =>
  matchesPythonVersion(file.requiresPython, options.pythonVersion) &&
  matchesPlatform(file, options.platform);

const matchesPlatform = (file: ArtifactFile, platform?: string) => {
  if (!platform || !file.platform || file.platform === "any") return true;
  return file.platform.includes(platform) || platform.includes(file.platform);
};

const matchesPythonVersion = (requiresPython: string | undefined, pythonVersion?: string) => {
  if (!requiresPython || !pythonVersion) return true;
  return requiresPython.split(",").every((constraint) => satisfiesConstraint(pythonVersion, constraint.trim()));
};

const satisfiesConstraint = (pythonVersion: string, constraint: string) => {
  const operator = readOperator(constraint);
  const target = parseVersion(trimOperator(constraint, operator));
  const actual = parseVersion(pythonVersion);
  if (!operator || !target || !actual) return true;
  return compare(operator, compareVersions(actual, target));
};

const readOperator = (constraint: string) =>
  [">=", "<=", "==", ">", "<"].find((operator) => constraint.startsWith(operator));

const trimOperator = (constraint: string, operator?: string) =>
  operator ? constraint.slice(operator.length) : constraint;

const parseVersion = (value: string) => {
  const match = /^(\d+)(?:\.(\d+))?/.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2] ?? "0")] as const;
};

const compareVersions = (
  actual: readonly [number, number],
  target: readonly [number, number]
) => {
  if (actual[0] !== target[0]) return actual[0] - target[0];
  return actual[1] - target[1];
};

const compare = (operator: string, delta: number) => {
  if (operator === "==") return delta === 0;
  if (operator === ">=") return delta >= 0;
  if (operator === "<=") return delta <= 0;
  if (operator === ">") return delta > 0;
  return delta < 0;
};
