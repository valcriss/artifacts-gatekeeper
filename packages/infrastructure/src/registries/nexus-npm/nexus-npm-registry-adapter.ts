import type {
  DownloadedArtifact,
  NpmPackageMetadata,
  NpmRegistryPort,
  NpmVersionMetadata
} from "@gatekeeper/application";

interface NexusPackagePayload {
  name: string;
  versions: Record<string, { dist?: { tarball?: string } }>;
  "dist-tags": Record<string, string>;
  time?: Record<string, string>;
  quarantine?: { versions?: string[] };
}

export class NexusNpmRegistryAdapter implements NpmRegistryPort {
  constructor(
    private readonly baseUrl: string,
    private readonly repository: string,
    private readonly credentials?: { username?: string; password?: string }
  ) {}

  async getPackageMetadata(packageName: string): Promise<NpmPackageMetadata> {
    const response = await this.fetchFromNexus(metadataUrl(this.baseUrl, this.repository, packageName));
    const payload = (await response.json()) as NexusPackagePayload;
    return {
      name: payload.name,
      versions: Object.keys(payload.versions),
      latest: payload["dist-tags"].latest ?? Object.keys(payload.versions)[0] ?? "latest",
      distTags: payload["dist-tags"],
      quarantinedVersions: payload.quarantine?.versions ?? [],
      internalUsage: countPublishedVersions(payload.time),
      versionDetails: toVersionDetails(payload)
    };
  }

  async downloadPackageVersion(packageName: string, version: string): Promise<DownloadedArtifact> {
    const metadata = await this.getPackageMetadata(packageName);
    const tarballUrl = metadata.versionDetails?.[version]?.tarballUrl;
    if (!tarballUrl) throw new Error(`No tarball URL found for ${packageName}@${version}`);
    const response = await this.fetchFromNexus(tarballUrl);
    return {
      content: new Uint8Array(await response.arrayBuffer()),
      sourceUrl: tarballUrl
    };
  }

  private async fetchFromNexus(url: string) {
    const response = await fetch(url, { headers: buildHeaders(this.credentials) });
    if (response.ok) return response;
    throw new Error(`Nexus request failed: ${response.status} ${response.statusText}`);
  }
}

const metadataUrl = (baseUrl: string, repository: string, packageName: string) =>
  `${baseUrl}/repository/${repository}/${encodeURIComponent(packageName)}`;

const buildHeaders = (credentials?: { username?: string; password?: string }) => {
  const header = buildBasicAuthHeader(credentials);
  return header ? { authorization: header } : undefined;
};

const buildBasicAuthHeader = (credentials?: { username?: string; password?: string }) => {
  if (!credentials?.username || !credentials.password) return undefined;
  const token = Buffer.from(`${credentials.username}:${credentials.password}`).toString("base64");
  return `Basic ${token}`;
};

const toVersionDetails = (payload: NexusPackagePayload) =>
  Object.fromEntries(
    Object.entries(payload.versions).map(([version, value]) => [
      version,
      toVersionMetadata(version, value, payload.time)
    ])
  ) as Record<string, NpmVersionMetadata>;

const toVersionMetadata = (
  version: string,
  value: { dist?: { tarball?: string } },
  time?: Record<string, string>
): NpmVersionMetadata => ({
  tarballUrl: value.dist?.tarball,
  publishedAt: time?.[version]
});

const countPublishedVersions = (time?: Record<string, string>) =>
  time ? Object.keys(time).filter((key) => key !== "created" && key !== "modified").length : undefined;
