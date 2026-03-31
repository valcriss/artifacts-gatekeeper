import type {
  PythonArtifactFile,
  PythonPackageMetadata,
  PythonRegistryPort
} from "@gatekeeper/application";

const metadataUrl = (baseUrl: string, repository: string, packageName: string) =>
  `${baseUrl}/repository/${repository}/simple/${encodeURIComponent(packageName)}/`;

const normalizeFiles = (files: Array<Record<string, unknown>>): PythonArtifactFile[] =>
  files.map((file) => ({
    name: String(file.name ?? "artifact"),
    version: file.version ? String(file.version) : undefined,
    kind: String(file.kind ?? "sdist") === "wheel" ? "wheel" as const : "sdist" as const,
    platform: file.platform ? String(file.platform) : undefined,
    requiresPython: file.requiresPython ? String(file.requiresPython) : undefined,
    yanked: Boolean(file.yanked)
  }));

export class NexusPythonRegistryAdapter implements PythonRegistryPort {
  constructor(
    private readonly baseUrl: string,
    private readonly repository: string
  ) {}

  async getPackageMetadata(packageName: string): Promise<PythonPackageMetadata> {
    const response = await fetch(metadataUrl(this.baseUrl, this.repository, packageName));
    const payload = (await response.json()) as {
      name?: string;
      versions?: string[];
      files?: Array<Record<string, unknown>>;
    };
    return {
      name: payload.name ?? packageName,
      versions: payload.versions ?? [],
      files: normalizeFiles(payload.files ?? [])
    };
  }
}
