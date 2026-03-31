import type { PlatformConfig } from "./api";

export type Ecosystem = "npm" | "python" | "docker";

export const isEcosystemEnabled = (
  features: PlatformConfig["features"],
  ecosystem: Ecosystem
) => features[ecosystem];

export const enabledEcosystems = (
  features: PlatformConfig["features"]
): Ecosystem[] =>
  ["npm", "python", "docker"].filter((ecosystem): ecosystem is Ecosystem =>
    isEcosystemEnabled(features, ecosystem as Ecosystem)
  );

export const sanitizeEcosystemFilter = (
  features: PlatformConfig["features"],
  value: string
) =>
  value === "npm" || value === "python" || value === "docker"
    ? (isEcosystemEnabled(features, value) ? value : "")
    : "";

export const toEcosystem = (value: string | undefined): Ecosystem | null =>
  value === "npm" || value === "python" || value === "docker" ? value : null;

export const isArtifactEcosystemEnabled = (
  features: PlatformConfig["features"],
  value: string | undefined
) => {
  const ecosystem = toEcosystem(value);
  return ecosystem ? isEcosystemEnabled(features, ecosystem) : false;
};
