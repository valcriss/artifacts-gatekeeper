import type { OciManifestKind } from "./analysis-port.js";

export interface NpmVersionMetadata {
  tarballUrl?: string;
  publishedAt?: string;
}

export interface NpmPackageMetadata {
  name: string;
  versions: string[];
  latest: string;
  distTags?: Record<string, string>;
  internalUsage?: number;
  quarantinedVersions?: string[];
  versionDetails?: Record<string, NpmVersionMetadata>;
}

export interface DownloadedArtifact {
  content: Uint8Array;
  sourceUrl: string;
}

export interface NpmRegistryPort {
  getPackageMetadata(packageName: string): Promise<NpmPackageMetadata>;
  downloadPackageVersion(packageName: string, version: string): Promise<DownloadedArtifact>;
}

export interface PythonArtifactFile {
  name: string;
  version?: string;
  kind: "wheel" | "sdist";
  platform?: string;
  requiresPython?: string;
  yanked?: boolean;
}

export interface PythonPackageMetadata {
  name: string;
  versions: string[];
  files: PythonArtifactFile[];
}

export interface PythonRegistryPort {
  getPackageMetadata(packageName: string): Promise<PythonPackageMetadata>;
}

export interface DockerImageMetadata {
  repository: string;
  tag: string;
  digest: string;
  mediaType?: string;
  manifestKind?: OciManifestKind;
  manifestCount?: number;
  platformCount?: number;
}

export interface DockerRegistryPort {
  resolveTag(repository: string, tag: string): Promise<DockerImageMetadata>;
}
