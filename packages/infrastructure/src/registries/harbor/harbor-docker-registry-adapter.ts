import type { DockerImageMetadata, DockerRegistryPort } from "@gatekeeper/application";

const manifestUrl = (baseUrl: string, repository: string, tag: string) =>
  `${baseUrl}/v2/${repository}/manifests/${tag}`;

export class HarborDockerRegistryAdapter implements DockerRegistryPort {
  constructor(
    private readonly baseUrl: string,
    private readonly credentials?: { username?: string; password?: string }
  ) {}

  async resolveTag(repository: string, tag: string): Promise<DockerImageMetadata> {
    const response = await fetch(manifestUrl(this.baseUrl, repository, tag), {
      headers: buildHeaders(this.credentials)
    });
    const payload = await response.json() as ManifestPayload;
    const digest = response.headers.get("docker-content-digest");
    if (!digest) throw new Error("Missing docker-content-digest header");
    return {
      repository,
      tag,
      digest,
      mediaType: payload.mediaType,
      manifestKind: detectManifestKind(payload.mediaType),
      manifestCount: countManifests(payload),
      platformCount: countPlatforms(payload)
    };
  }
}

interface ManifestPayload {
  mediaType?: string;
  manifests?: Array<{
    platform?: { os?: string; architecture?: string };
  }>;
}

const buildHeaders = (credentials?: { username?: string; password?: string }) => ({
  Accept: [
    "application/vnd.oci.image.index.v1+json",
    "application/vnd.oci.image.manifest.v1+json",
    "application/vnd.docker.distribution.manifest.list.v2+json",
    "application/vnd.docker.distribution.manifest.v2+json"
  ].join(", "),
  ...(credentials?.username && credentials.password
    ? { Authorization: `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString("base64")}` }
    : {})
});

const detectManifestKind = (mediaType?: string) => {
  if (!mediaType) return "unknown";
  if (mediaType.includes("manifest.list") || mediaType.includes(".image.index.")) return "index";
  if (mediaType.includes("manifest")) return "manifest";
  return "unknown";
};

const countManifests = (payload: ManifestPayload) => payload.manifests?.length ?? fallbackCount(payload.mediaType);

const countPlatforms = (payload: ManifestPayload) => {
  const keys = (payload.manifests ?? [])
    .map((entry) => `${entry.platform?.os ?? "unknown"}/${entry.platform?.architecture ?? "unknown"}`);
  return keys.length ? new Set(keys).size : fallbackCount(payload.mediaType);
};

const fallbackCount = (mediaType?: string) => (detectManifestKind(mediaType) === "manifest" ? 1 : 0);
