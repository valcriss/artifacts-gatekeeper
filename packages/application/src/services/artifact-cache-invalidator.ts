import type {
  ArtifactRepository,
  MetadataCachePort,
  DecisionCachePort,
  ResolutionCachePort
} from "../index.js";
import { cacheKeys } from "../index.js";

export class ArtifactCacheInvalidator {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly metadataCache: MetadataCachePort,
    private readonly decisionCache: DecisionCachePort,
    private readonly resolutionCache: ResolutionCachePort
  ) {}

  async invalidate(artifactId: string) {
    const artifact = await this.artifacts.findById(artifactId);
    if (!artifact) return;
    await this.invalidateMetadata(artifact.identifier);
    await this.invalidateDecision(artifact.identifier);
    await this.invalidateResolution(artifact.identifier);
  }

  private async invalidateMetadata(identifier: {
    type: string;
    name: string;
    version?: string;
    tag?: string;
  }) {
    const key = metadataKey(identifier);
    if (!key) return;
    await this.metadataCache.delete(key);
  }

  private async invalidateDecision(identifier: {
    type: string;
    name: string;
    version?: string;
    tag?: string;
    digest?: string;
  }) {
    const version = decisionVersion(identifier);
    await this.decisionCache.delete(cacheKeys.decision(identifier.type, identifier.name, version));
  }

  private async invalidateResolution(identifier: {
    type: string;
    name: string;
    version?: string;
    tag?: string;
    digest?: string;
  }) {
    await this.resolutionCache.delete(cacheKeys.resolution(resolutionType(identifier), identifier.name));
    const key = resolutionVersion(identifier);
    if (!key) return;
    await this.resolutionCache.delete(cacheKeys.resolution(resolutionType(identifier), identifier.name, key));
  }
}

const metadataKey = (identifier: {
  type: string;
  name: string;
  version?: string;
  tag?: string;
}) => {
  if (identifier.type === "docker" && identifier.tag) {
    return cacheKeys.metadata("docker", `${identifier.name}:${identifier.tag}`);
  }
  if (identifier.type === "python") return cacheKeys.metadata("pypi", identifier.name);
  return cacheKeys.metadata(identifier.type, identifier.name);
};

const decisionVersion = (identifier: {
  type: string;
  version?: string;
  tag?: string;
  digest?: string;
}) => {
  if (identifier.type === "docker") return identifier.digest ?? identifier.tag ?? "latest";
  if (identifier.type === "python") return identifier.version ?? "latest";
  return identifier.version ?? identifier.tag ?? "latest";
};

const resolutionType = (identifier: { type: string }) => (identifier.type === "python" ? "pypi" : identifier.type);

const resolutionVersion = (identifier: {
  type: string;
  version?: string;
  tag?: string;
  digest?: string;
}) => {
  if (identifier.type === "docker") return identifier.tag ?? undefined;
  return identifier.version ?? identifier.tag ?? identifier.digest;
};
