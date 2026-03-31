import { describe, expect, it, vi } from "vitest";
import { ArtifactCacheInvalidator } from "./artifact-cache-invalidator.js";

describe("ArtifactCacheInvalidator", () => {
  it("invalidates docker caches using tag for resolution and digest for decision", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-docker-1",
        catalogKey: "docker:library/nginx:sha256:docker",
        identifier: {
          type: "docker" as const,
          name: "library/nginx",
          tag: "latest",
          digest: "sha256:docker"
        },
        metadata: {}
      }))
    };
    const metadataCache = { delete: vi.fn(async () => undefined) };
    const decisionCache = { delete: vi.fn(async () => undefined) };
    const resolutionCache = { delete: vi.fn(async () => undefined) };
    const invalidator = new ArtifactCacheInvalidator(
      artifacts as never,
      metadataCache as never,
      decisionCache as never,
      resolutionCache as never
    );

    await invalidator.invalidate("artifact-docker-1");

    expect(metadataCache.delete).toHaveBeenCalledWith("gk:meta:docker:library/nginx:latest");
    expect(decisionCache.delete).toHaveBeenCalledWith("gk:decision:docker:library/nginx:sha256:docker");
    expect(resolutionCache.delete).toHaveBeenCalledWith("gk:resolve:docker:library/nginx:latest");
  });

  it("invalidates python keys with the pypi namespace", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-python-1",
        catalogKey: "python:requests:2.32.3",
        identifier: {
          type: "python" as const,
          name: "requests",
          version: "2.32.3"
        },
        metadata: {}
      }))
    };
    const metadataCache = { delete: vi.fn(async () => undefined) };
    const decisionCache = { delete: vi.fn(async () => undefined) };
    const resolutionCache = { delete: vi.fn(async () => undefined) };
    const invalidator = new ArtifactCacheInvalidator(
      artifacts as never,
      metadataCache as never,
      decisionCache as never,
      resolutionCache as never
    );

    await invalidator.invalidate("artifact-python-1");

    expect(metadataCache.delete).toHaveBeenCalledWith("gk:meta:pypi:requests");
    expect(decisionCache.delete).toHaveBeenCalledWith("gk:decision:python:requests:2.32.3");
    expect(resolutionCache.delete).toHaveBeenCalledWith("gk:resolve:pypi:requests:latest");
    expect(resolutionCache.delete).toHaveBeenCalledWith("gk:resolve:pypi:requests:2.32.3");
  });

  it("returns early when the artifact no longer exists", async () => {
    const metadataCache = { delete: vi.fn(async () => undefined) };
    const decisionCache = { delete: vi.fn(async () => undefined) };
    const resolutionCache = { delete: vi.fn(async () => undefined) };
    const invalidator = new ArtifactCacheInvalidator(
      { findById: vi.fn(async () => null) } as never,
      metadataCache as never,
      decisionCache as never,
      resolutionCache as never
    );

    await invalidator.invalidate("missing");

    expect(metadataCache.delete).not.toHaveBeenCalled();
    expect(decisionCache.delete).not.toHaveBeenCalled();
    expect(resolutionCache.delete).not.toHaveBeenCalled();
  });

  it("invalidates npm keys with version-based cache entries", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-npm-1",
        catalogKey: "npm:lodash:4.17.21",
        identifier: {
          type: "npm" as const,
          name: "lodash",
          version: "4.17.21"
        },
        metadata: {}
      }))
    };
    const metadataCache = { delete: vi.fn(async () => undefined) };
    const decisionCache = { delete: vi.fn(async () => undefined) };
    const resolutionCache = { delete: vi.fn(async () => undefined) };
    const invalidator = new ArtifactCacheInvalidator(
      artifacts as never,
      metadataCache as never,
      decisionCache as never,
      resolutionCache as never
    );

    await invalidator.invalidate("artifact-npm-1");

    expect(metadataCache.delete).toHaveBeenCalledWith("gk:meta:npm:lodash");
    expect(decisionCache.delete).toHaveBeenCalledWith("gk:decision:npm:lodash:4.17.21");
    expect(resolutionCache.delete).toHaveBeenCalledWith("gk:resolve:npm:lodash:latest");
    expect(resolutionCache.delete).toHaveBeenCalledWith("gk:resolve:npm:lodash:4.17.21");
  });

  it("falls back to latest decision keys when npm version is missing", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-npm-2",
        catalogKey: "npm:lodash",
        identifier: { type: "npm" as const, name: "lodash" },
        metadata: {}
      }))
    };
    const decisionCache = { delete: vi.fn(async () => undefined) };
    const resolutionCache = { delete: vi.fn(async () => undefined) };
    const invalidator = new ArtifactCacheInvalidator(
      artifacts as never,
      { delete: vi.fn(async () => undefined) } as never,
      decisionCache as never,
      resolutionCache as never
    );

    await invalidator.invalidate("artifact-npm-2");

    expect(decisionCache.delete).toHaveBeenCalledWith("gk:decision:npm:lodash:latest");
    expect(resolutionCache.delete).toHaveBeenCalledTimes(1);
  });

  it("skips docker tag-specific cache invalidation when only a digest is known", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-docker-2",
        catalogKey: "docker:library/nginx:sha256:docker",
        identifier: {
          type: "docker" as const,
          name: "library/nginx",
          digest: "sha256:docker"
        },
        metadata: {}
      }))
    };
    const metadataCache = { delete: vi.fn(async () => undefined) };
    const resolutionCache = { delete: vi.fn(async () => undefined) };
    const invalidator = new ArtifactCacheInvalidator(
      artifacts as never,
      metadataCache as never,
      { delete: vi.fn(async () => undefined) } as never,
      resolutionCache as never
    );

    await invalidator.invalidate("artifact-docker-2");

    expect(metadataCache.delete).toHaveBeenCalledWith("gk:meta:docker:library/nginx");
    expect(resolutionCache.delete).toHaveBeenCalledTimes(1);
  });
});
