import { describe, expect, it, vi } from "vitest";
import { RefreshArtifactMetadataUseCase } from "./refresh-artifact-metadata-use-case.js";

describe("RefreshArtifactMetadataUseCase", () => {
  it("refreshes npm metadata into cache, persists it, and invalidates fast paths", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-1",
        catalogKey: "npm:lodash:4.17.20",
        identifier: { type: "npm" as const, name: "lodash", version: "4.17.20" },
        metadata: {}
      })),
      save: vi.fn(async (value) => value)
    };
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "lodash",
        versions: ["4.17.20", "4.17.21"],
        latest: "4.17.21"
      }))
    };
    const useCase = new RefreshArtifactMetadataUseCase(
      artifacts as never,
      { replaceForArtifact: vi.fn() } as never,
      npmRegistry as never,
      { getPackageMetadata: vi.fn() } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      cacheOnlyDelete() as never,
      scheduler() as never
    );

    const result = await useCase.execute("artifact-1");

    expect(result).toEqual({
      artifactId: "artifact-1",
      ecosystem: "npm",
      refreshed: true,
      requestedReference: "4.17.20",
      resolvedReference: "4.17.21",
      analysisEnqueued: true
    });
    expect(artifacts.save).toHaveBeenCalledOnce();
  });

  it("returns null when the artifact does not exist", async () => {
    const useCase = new RefreshArtifactMetadataUseCase(
      { findById: vi.fn(async () => null) } as never,
      { replaceForArtifact: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      cacheOnlyDelete() as never
    );

    const result = await useCase.execute("missing");

    expect(result).toBeNull();
  });

  it("refreshes docker metadata and enqueues a digest-aware analysis", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-2",
        catalogKey: "docker:nginx:sha256:old",
        identifier: { type: "docker" as const, name: "nginx", tag: "latest", digest: "sha256:old" },
        metadata: {}
      })),
      save: vi.fn(async (value) => value)
    };
    const metadataCache = cacheStore();
    const decisionCache = cacheOnlyDelete();
    const resolutionCache = cacheOnlyDelete();
    const jobScheduler = scheduler();
    const useCase = new RefreshArtifactMetadataUseCase(
      artifacts as never,
      { replaceForArtifact: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      {
        resolveTag: vi.fn(async () => ({
          repository: "nginx",
          tag: "latest",
          digest: "sha256:new",
          mediaType: "application/vnd.oci.image.manifest.v1+json",
          manifestKind: "manifest",
          manifestCount: 1,
          platformCount: 1
        }))
      } as never,
      metadataCache as never,
      decisionCache as never,
      resolutionCache as never,
      jobScheduler as never
    );

    const result = await useCase.execute("artifact-2");

    expect(result?.resolvedReference).toBe("sha256:new");
    expect(metadataCache.delete).toHaveBeenCalledWith("gk:meta:docker:nginx:latest");
    expect(decisionCache.delete).toHaveBeenCalledWith("gk:decision:docker:nginx:sha256:old");
    expect(jobScheduler.enqueue).toHaveBeenCalledWith("analyze-artifact", {
      artifactId: "artifact-2",
      ecosystem: "docker",
      repository: "nginx",
      name: "nginx",
      tag: "latest",
      digest: "sha256:new",
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      manifestKind: "manifest",
      manifestCount: 1,
      platformCount: 1
    });
  });

  it("uses the persisted requested tag when the docker identifier no longer carries one", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-4",
        catalogKey: "docker:library/nginx:sha256:old",
        identifier: { type: "docker" as const, name: "library/nginx", digest: "sha256:old" },
        metadata: { docker: { requestedTag: "stable" } }
      })),
      save: vi.fn(async (value) => value)
    };
    const dockerRegistry = {
      resolveTag: vi.fn(async () => ({
        repository: "library/nginx",
        tag: "stable",
        digest: "sha256:stable",
        mediaType: "application/vnd.oci.image.manifest.v1+json"
      }))
    };
    const useCase = new RefreshArtifactMetadataUseCase(
      artifacts as never,
      { replaceForArtifact: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      dockerRegistry as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      cacheOnlyDelete() as never
    );

    const result = await useCase.execute("artifact-4");

    expect(result?.requestedReference).toBe("stable");
    expect(dockerRegistry.resolveTag).toHaveBeenCalledWith("library/nginx", "stable");
  });

  it("refreshes python metadata, files, and analysis inputs", async () => {
    const artifactFiles = { replaceForArtifact: vi.fn(async () => undefined) };
    const scheduler = { enqueue: vi.fn(async () => undefined) };
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-python-1",
        catalogKey: "python:requests:2.32.3",
        identifier: { type: "python" as const, name: "requests", version: "2.32.3" },
        metadata: { python: { runtime: "3.11", platform: "linux-x86_64" } }
      })),
      save: vi.fn(async (value) => value)
    };
    const useCase = new RefreshArtifactMetadataUseCase(
      artifacts as never,
      artifactFiles as never,
      { getPackageMetadata: vi.fn() } as never,
      {
        getPackageMetadata: vi.fn(async () => ({
          name: "requests",
          versions: ["2.32.3"],
          files: [
            {
              version: "2.32.3",
              name: "requests-2.32.3-py3-none-any.whl",
              kind: "wheel",
              platform: "linux-x86_64",
              requiresPython: ">=3.8",
              yanked: false
            }
          ]
        }))
      } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      cacheOnlyDelete() as never,
      scheduler as never
    );

    const result = await useCase.execute("artifact-python-1");

    expect(result).toEqual({
      artifactId: "artifact-python-1",
      ecosystem: "python",
      refreshed: true,
      requestedReference: "2.32.3",
      resolvedReference: "requests-2.32.3-py3-none-any.whl",
      analysisEnqueued: true
    });
    expect(artifactFiles.replaceForArtifact).toHaveBeenCalledOnce();
    expect(scheduler.enqueue).toHaveBeenCalledWith("analyze-artifact", {
      artifactId: "artifact-python-1",
      ecosystem: "python",
      packageName: "requests",
      name: "requests",
      version: "2.32.3",
      pythonVersion: "3.11",
      platform: "linux-x86_64"
    });
  });

  it("uses latest python version and default resolution cache coordinates when no summary exists", async () => {
    const resolutionCache = cacheOnlyDelete();
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-python-2",
        catalogKey: "python:urllib3",
        identifier: { type: "python" as const, name: "urllib3" },
        metadata: {}
      })),
      save: vi.fn(async (value) => value)
    };
    const useCase = new RefreshArtifactMetadataUseCase(
      artifacts as never,
      { replaceForArtifact: vi.fn(async () => undefined) } as never,
      { getPackageMetadata: vi.fn() } as never,
      {
        getPackageMetadata: vi.fn(async () => ({
          name: "urllib3",
          versions: ["2.1.0", "2.2.0"],
          files: [{ version: "2.2.0", name: "urllib3-2.2.0-py3-none-any.whl", kind: "wheel" }]
        }))
      } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      resolutionCache as never
    );

    await useCase.execute("artifact-python-2");

    expect(resolutionCache.delete).toHaveBeenCalledWith("gk:resolve:pypi:urllib3:2.2.0:default:any");
  });

  it("keeps python summary nullable when refreshed files are missing metadata", async () => {
    const artifacts = {
      findById: vi.fn(async () => ({
        id: "artifact-python-3",
        catalogKey: "python:demo:1.0.0",
        identifier: { type: "python" as const, name: "demo", version: "1.0.0" },
        metadata: {}
      })),
      save: vi.fn(async (value) => value)
    };
    const useCase = new RefreshArtifactMetadataUseCase(
      artifacts as never,
      { replaceForArtifact: vi.fn(async () => undefined) } as never,
      { getPackageMetadata: vi.fn() } as never,
      {
        getPackageMetadata: vi.fn(async () => ({
          name: "demo",
          versions: ["1.0.0"],
          files: [{ name: "demo-1.0.0.tar.gz", kind: "sdist" }]
        }))
      } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      cacheOnlyDelete() as never
    );

    await useCase.execute("artifact-python-3");

    expect(artifacts.save).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        python: expect.objectContaining({
          selectedKind: "sdist",
          runtime: null,
          platform: null
        })
      })
    }));
  });

  it("returns null for artifacts outside supported ecosystems", async () => {
    const useCase = new RefreshArtifactMetadataUseCase(
      {
        findById: vi.fn(async () => ({
          id: "artifact-python-1",
          catalogKey: "maven:demo:1.0.0",
          identifier: { type: "maven" as const, name: "demo", version: "1.0.0" },
          metadata: {}
        }))
      } as never,
      { replaceForArtifact: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      { getPackageMetadata: vi.fn() } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      cacheOnlyDelete() as never,
      cacheOnlyDelete() as never
    );

    const result = await useCase.execute("artifact-python-1");

    expect(result).toBeNull();
  });

  it("invalidates using the latest version when the artifact has no pinned version", async () => {
    const decisionCache = cacheOnlyDelete();
    const useCase = new RefreshArtifactMetadataUseCase(
      {
        findById: vi.fn(async () => ({
          id: "artifact-3",
          catalogKey: "npm:lodash:latest",
          identifier: { type: "npm" as const, name: "lodash" },
          metadata: {}
        })),
        save: vi.fn(async (value) => value)
      } as never,
      { replaceForArtifact: vi.fn() } as never,
      {
        getPackageMetadata: vi.fn(async () => ({
          name: "lodash",
          versions: ["4.17.21"],
          latest: "4.17.21"
        }))
      } as never,
      { getPackageMetadata: vi.fn() } as never,
      { resolveTag: vi.fn() } as never,
      cacheStore() as never,
      decisionCache as never,
      cacheOnlyDelete() as never
    );

    await useCase.execute("artifact-3");

    expect(decisionCache.delete).toHaveBeenCalledWith("gk:decision:npm:lodash:4.17.21");
  });
});

const cacheStore = () => ({
  get: vi.fn(),
  set: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined)
});

const cacheOnlyDelete = () => ({
  delete: vi.fn(async () => undefined)
});

const scheduler = () => ({
  enqueue: vi.fn(async () => undefined)
});
