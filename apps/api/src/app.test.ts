import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import type { ApiDependencies } from "./types.js";

describe("api app", () => {
  let activeScoring = {
    version: 1,
    createdBy: "admin@gatekeeper.local",
    createdAt: "2026-03-31T00:00:00.000Z",
    policy: {
      weights: {
        vulnerabilities: 25,
        supplyChain: 20,
        provenance: 15,
        freshness: 10,
        maintenance: 10,
        reputation: 10,
        hygiene: 10
      },
      thresholds: { warn: 40, review: 60, block: 80 }
    }
  };

  const deps: ApiDependencies = {
    artifacts: {
      findById: vi.fn(async () => ({
        id: "artifact-1",
        catalogKey: "npm:lodash:4.17.21",
        identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
        metadata: {}
      })),
      findLatestStateById: vi.fn(async () => ({
        id: "artifact-1",
        catalogKey: "npm:lodash:4.17.21",
        type: "npm",
        identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
        displayName: "lodash@4.17.21",
        requestedVersionOrTag: "4.17.21",
        resolvedVersionOrDigest: "4.17.21",
        metadataSummary: {
          ecosystem: "npm",
          version: "4.17.21",
          immutableDigest: null
        },
        analysisSummary: {
          source: "analysis",
          effectiveStatus: "warn",
          topReasons: [],
          scanStatus: "pending",
          scanner: null,
          resolvedVersion: "4.17.21",
          vulnerabilities: null,
          unavailableReason: null,
          quarantined: false
        },
        decision: {
          artifactId: "artifact-1",
          status: "warn" as const,
          effectiveStatus: "warn" as const,
          mode: "warn" as const,
          score: 55,
          breakdown: {
            vulnerabilities: 20,
            supplyChain: 20,
            provenance: 10,
            freshness: 5,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: [],
          source: "analysis" as const
        }
      })),
      save: vi.fn(async (value) => ({
        id: value.id ?? (String(value.catalogKey).startsWith("docker:") ? "artifact-docker-1" : "artifact-1"),
        catalogKey: value.catalogKey,
        identifier: value.identifier,
        metadata: value.metadata
      })),
      search: vi.fn(async () => [
        {
          id: "artifact-1",
          catalogKey: "npm:lodash:4.17.21",
          identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
          metadata: {}
        }
      ]),
      searchPage: vi.fn(async () => ({
        items: [
          {
            id: "artifact-1",
            catalogKey: "npm:lodash:4.17.21",
            identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
            metadata: {}
          }
        ],
        total: 1,
        page: 1,
        limit: 20
      })),
      searchPageLatestState: vi.fn(async () => ({
        items: [
          {
            id: "artifact-1",
            catalogKey: "npm:lodash:4.17.21",
            type: "npm",
            identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
            displayName: "lodash@4.17.21",
            requestedVersionOrTag: "4.17.21",
            resolvedVersionOrDigest: "4.17.21",
            metadataSummary: {
              ecosystem: "npm",
              version: "4.17.21",
              immutableDigest: null
            },
            analysisSummary: {
              source: "analysis",
              effectiveStatus: "warn",
              topReasons: [],
              scanStatus: "pending",
              scanner: null,
              resolvedVersion: "4.17.21",
              vulnerabilities: null,
              unavailableReason: null,
              quarantined: false
            },
            decision: {
              artifactId: "artifact-1",
              status: "warn" as const,
              effectiveStatus: "warn" as const,
              mode: "warn" as const,
              score: 55,
              breakdown: {
                vulnerabilities: 20,
                supplyChain: 20,
                provenance: 10,
                freshness: 5,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: [],
              source: "analysis" as const
            }
          }
        ],
        total: 1,
        page: 1,
        limit: 20
      })),
      searchPageWithLatestDecision: vi.fn(async () => ({
        items: [
          {
            artifact: {
              id: "artifact-1",
              catalogKey: "npm:lodash:4.17.21",
              identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
              metadata: {}
            },
            decision: {
              artifactId: "artifact-1",
              status: "warn" as const,
              effectiveStatus: "warn" as const,
              mode: "warn" as const,
              score: 55,
              breakdown: {
                vulnerabilities: 20,
                supplyChain: 20,
                provenance: 10,
                freshness: 5,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: [],
              source: "analysis" as const
            }
          }
        ],
        total: 1,
        page: 1,
        limit: 20
      })),
      listLatestStates: vi.fn(async () => [
        {
          id: "artifact-1",
          catalogKey: "npm:lodash:4.17.21",
          type: "npm",
          identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
          displayName: "lodash@4.17.21",
          requestedVersionOrTag: "4.17.21",
          resolvedVersionOrDigest: "4.17.21",
          metadataSummary: {
            ecosystem: "npm",
            version: "4.17.21",
            immutableDigest: null
          },
          analysisSummary: {
            source: "analysis",
            effectiveStatus: "warn",
            topReasons: [],
            scanStatus: "pending",
            scanner: null,
            resolvedVersion: "4.17.21",
            vulnerabilities: null,
            unavailableReason: null,
            quarantined: false
          },
          decision: {
            artifactId: "artifact-1",
            status: "warn" as const,
            effectiveStatus: "warn" as const,
            mode: "warn" as const,
            score: 55,
            breakdown: {
              vulnerabilities: 20,
              supplyChain: 20,
              provenance: 10,
              freshness: 5,
              maintenance: 0,
              reputation: 0,
              hygiene: 0
            },
            reasons: [],
            source: "analysis" as const
          }
        }
      ]),
      listLatestStatesByIds: vi.fn(async () => [
        {
          id: "artifact-1",
          catalogKey: "npm:lodash:4.17.21",
          type: "npm",
          identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
          displayName: "lodash@4.17.21",
          requestedVersionOrTag: "4.17.21",
          resolvedVersionOrDigest: "4.17.21",
          metadataSummary: {
            ecosystem: "npm",
            version: "4.17.21",
            immutableDigest: null
          },
          analysisSummary: {
            source: "analysis",
            effectiveStatus: "warn",
            topReasons: [],
            scanStatus: "pending",
            scanner: null,
            resolvedVersion: "4.17.21",
            vulnerabilities: null,
            unavailableReason: null,
            quarantined: false
          },
          decision: {
            artifactId: "artifact-1",
            status: "warn" as const,
            effectiveStatus: "warn" as const,
            mode: "warn" as const,
            score: 55,
            breakdown: {
              vulnerabilities: 20,
              supplyChain: 20,
              provenance: 10,
              freshness: 5,
              maintenance: 0,
              reputation: 0,
              hygiene: 0
            },
            reasons: [],
            source: "analysis" as const
          }
        }
      ]),
      listWithLatestDecision: vi.fn(async () => [
        {
          artifact: {
            id: "artifact-1",
            catalogKey: "npm:lodash:4.17.21",
            identifier: { type: "npm" as const, name: "lodash", version: "4.17.21" },
            metadata: {}
          },
          decision: {
            artifactId: "artifact-1",
            status: "warn" as const,
            effectiveStatus: "warn" as const,
            mode: "warn" as const,
            score: 55,
            breakdown: {
              vulnerabilities: 20,
              supplyChain: 20,
              provenance: 10,
              freshness: 5,
              maintenance: 0,
              reputation: 0,
              hygiene: 0
            },
            reasons: [],
            source: "analysis" as const
          }
        }
      ]),
      findByCatalogKey: vi.fn(async () => null)
    },
    artifactFiles: {
      listByArtifactId: vi.fn(async () => [
        {
          name: "requests-2.32.3-py3-none-any.whl",
          version: "2.32.3",
          kind: "wheel" as const,
          platform: "any",
          requiresPython: ">=3.8",
          yanked: false
        }
      ]),
      replaceForArtifact: vi.fn(async (_artifactId, files) => files)
    },
    decisions: {
      findLatestByArtifactId: vi.fn(async (artifactId: string) =>
        artifactId === "artifact-1"
          ? {
              artifactId: "artifact-1",
              status: "warn" as const,
              effectiveStatus: "warn" as const,
              mode: "warn" as const,
              score: 55,
              breakdown: {
                vulnerabilities: 20,
                supplyChain: 20,
                provenance: 10,
                freshness: 5,
                maintenance: 0,
                reputation: 0,
                hygiene: 0
              },
              reasons: [],
              source: "analysis" as const
            }
          : null
      ),
      listByArtifactId: vi.fn(async () => []),
      findLatestByArtifactIds: vi.fn(async () => ({
        "artifact-1": {
          artifactId: "artifact-1",
          status: "warn" as const,
          effectiveStatus: "warn" as const,
          mode: "warn" as const,
          score: 55,
          breakdown: {
            vulnerabilities: 20,
            supplyChain: 20,
            provenance: 10,
            freshness: 5,
            maintenance: 0,
            reputation: 0,
            hygiene: 0
          },
          reasons: [],
          source: "analysis" as const
        }
      })),
      save: vi.fn(async (value) => value)
    },
    requests: {
      create: vi.fn(async (value) => value),
      findById: vi.fn(async (requestId: string) => ({
        id: requestId,
        artifactId: "artifact-1",
        requestedBy: "guest@gatekeeper.local",
        reason: "Need approval",
        status: "pending" as const
      })),
      list: vi.fn(async () => [
        {
          id: "request-1",
          artifactId: "artifact-1",
          requestedBy: "guest@gatekeeper.local",
          reason: "Need approval",
          status: "pending" as const
        }
      ]),
      listByRequestedBy: vi.fn(async (requestedBy: string) => [
        {
          id: "request-mine-1",
          artifactId: "artifact-1",
          requestedBy,
          reason: "My request",
          status: "pending" as const
        }
      ]),
      review: vi.fn(async (requestId, status, reviewedBy, reviewComment) => ({
        id: requestId,
        artifactId: "artifact-1",
        requestedBy: "guest@gatekeeper.local",
        reason: "Need approval",
        status,
        reviewedBy,
        reviewComment
      })),
      listByArtifactId: vi.fn(async () => [])
    },
    analyses: {
      create: vi.fn(async (value) => value),
      listByArtifactId: vi.fn(async () => [])
    },
    overrides: {
      create: vi.fn(async (value) => value),
      listByArtifactId: vi.fn(async () => [])
    },
    scoringConfigs: {
      getActive: vi.fn(async () => activeScoring),
      listVersions: vi.fn(async () => []),
      save: vi.fn(async (value) => {
        activeScoring = {
          ...activeScoring,
          version: activeScoring.version + 1,
          createdBy: "admin@gatekeeper.local",
          createdAt: "2026-03-31T00:00:00.000Z",
          policy: value
        };
        return activeScoring;
      })
    },
    auditLogs: { record: vi.fn(), listForTarget: vi.fn(async () => []) },
    metadataCache: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined)
    },
    decisionCache: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined)
    },
    resolutionCache: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined)
    },
    npmRegistry: {
      getPackageMetadata: vi.fn(async () => ({
        name: "lodash",
        versions: ["4.17.20", "4.17.21"],
        latest: "4.17.21",
        internalUsage: 120,
        quarantinedVersions: []
      })),
      downloadPackageVersion: vi.fn(async () => ({
        content: new TextEncoder().encode("package"),
        sourceUrl: "https://nexus.local/lodash/-/lodash-4.17.21.tgz"
      }))
    },
    pythonRegistry: {
      getPackageMetadata: vi.fn(async () => ({
        name: "requests",
        versions: ["2.32.3"],
        files: [
          {
            version: "2.32.3",
            name: "requests-2.32.3-py3-none-any.whl",
            kind: "wheel" as const,
            platform: "any",
            requiresPython: ">=3.8",
            yanked: false
          }
        ]
      }))
    },
    dockerRegistry: {
      resolveTag: vi.fn(async () => ({
        repository: "library/nginx",
        tag: "latest",
        digest: "sha256:docker",
        mediaType: "application/vnd.oci.image.manifest.v1+json"
      }))
    },
    scheduler: {
      enqueue: vi.fn(async () => undefined)
    },
    platformConfigs: {
      get: vi.fn(async () => ({
        mode: "warn" as const,
        updatedAt: "2026-03-31T12:00:00.000Z",
        updatedBy: "admin@gatekeeper.local"
      })),
      saveMode: vi.fn(async (mode: "observation" | "warn" | "enforce", updatedBy: string) => ({
        mode,
        updatedAt: "2026-03-31T13:00:00.000Z",
        updatedBy
      }))
    },
    authService: {
      verifyCredentials: vi.fn(async () => ({
        email: "admin@gatekeeper.local",
        role: "admin" as const
      }))
    },
    sessionTokens: {
      sign: vi.fn(async () => "token-from-service")
    },
    health: {
      database: vi.fn(async () => true),
      redis: vi.fn(async () => true),
      scheduler: vi.fn(async () => true),
      trivy: vi.fn(async () => "enabled" as const)
    },
    features: {
      npm: true,
      python: true,
      docker: true
    },
    mode: "observation" as const
  };

  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    app = await buildApp(deps);
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns artifacts", async () => {
    const response = await app.inject({ method: "GET", url: "/api/artifacts" });
    expect(response.statusCode).toBe(200);
    expect(response.json().items[0].catalogKey).toBe("npm:lodash:4.17.21");
  });

  it("filters artifacts by status and minimum score", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/artifacts?status=warn&minScore=50&version=4.17.21"
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().items).toHaveLength(1);
    expect(response.json().total).toBe(1);
  });

  it("passes score range filters to the artifacts search use case", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/artifacts?status=warn&minScore=50&maxScore=80&version=4.17.21"
    });
    expect(response.statusCode).toBe(200);
    expect(deps.artifacts.searchPageLatestState).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "warn",
        minScore: 50,
        maxScore: 80,
        version: "4.17.21"
      })
    );
  });

  it("returns enriched health information", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json().status).toBe("ok");
    expect(response.json().checks.database).toBe(true);
    expect(response.json().checks.trivy).toBe("enabled");
  });

  it("returns artifact details", async () => {
    const response = await app.inject({ method: "GET", url: "/api/artifacts/artifact-1" });
    expect(response.statusCode).toBe(200);
    expect(response.json().id).toBe("artifact-1");
  });

  it("returns dashboard metrics", async () => {
    const response = await app.inject({ method: "GET", url: "/api/dashboard" });
    expect(response.statusCode).toBe(200);
    expect(response.json().totalArtifacts).toBe(1);
    expect(response.json().ecosystems[0].type).toBe("npm");
    expect(response.json().scanStatuses.pending).toBe(1);
    expect(response.json().requests.pending).toBe(1);
    expect(response.json().attentionRequiredArtifacts[0].catalogKey).toBe("npm:lodash:4.17.21");
    expect(response.json().wouldBlockArtifacts).toEqual([]);
  });

  it("returns the persisted platform configuration", async () => {
    const response = await app.inject({ method: "GET", url: "/api/platform" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      mode: "warn",
      features: {
        npm: true,
        python: true,
        docker: true
      },
      updatedAt: "2026-03-31T12:00:00.000Z",
      updatedBy: "admin@gatekeeper.local"
    });
  });

  it("authenticates users", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@gatekeeper.local", password: "admin123" }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().token).toBeTruthy();
    expect(response.json().user.email).toBe("admin@gatekeeper.local");
  });

  it("returns the current session for authenticated users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().email).toBe("admin@gatekeeper.local");
    expect(response.json().role).toBe("admin");
  });

  it("creates approval requests for authenticated users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "POST",
      url: "/api/requests",
      headers: { authorization: `Bearer ${token}` },
      payload: { artifactId: "artifact-1", reason: "Need approval" }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().status).toBe("pending");
  });

  it("lists approval requests for admins only", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "GET",
      url: "/api/requests",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()[0].id).toBe("request-1");
    expect(response.json()[0].artifact.displayName).toBe("lodash@4.17.21");
  });

  it("rejects approval queue listing for guests", async () => {
    const token = app.jwt.sign({ email: "guest@gatekeeper.local", role: "guest" });
    const response = await app.inject({
      method: "GET",
      url: "/api/requests",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(403);
  });

  it("lists only the current user's requests", async () => {
    const token = app.jwt.sign({ email: "guest@gatekeeper.local", role: "guest" });
    const response = await app.inject({
      method: "GET",
      url: "/api/requests/mine",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()[0].requestedBy).toBe("guest@gatekeeper.local");
    expect(deps.requests.listByRequestedBy).toHaveBeenCalledWith("guest@gatekeeper.local");
  });

  it("returns admin scoring for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "GET",
      url: "/api/admin/scoring",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().active.thresholds.block).toBe(80);
    expect(response.json().insights.preview).toEqual({
      sampleSize: 1,
      approved: 0,
      warn: 1,
      review: 0,
      blocked: 0
    });
  });

  it("updates scoring for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "PUT",
      url: "/api/admin/scoring",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        weights: {
          vulnerabilities: 30,
          supplyChain: 20,
          provenance: 10,
          freshness: 10,
          maintenance: 10,
          reputation: 10,
          hygiene: 10
        },
        thresholds: { warn: 40, review: 60, block: 80 }
      }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().weights.vulnerabilities).toBe(30);
  });

  it("rejects admin scoring for guests", async () => {
    const token = app.jwt.sign({ email: "guest@gatekeeper.local", role: "guest" });
    const response = await app.inject({
      method: "GET",
      url: "/api/admin/scoring",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(403);
  });

  it("updates the platform mode for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "PUT",
      url: "/api/admin/platform",
      headers: { authorization: `Bearer ${token}` },
      payload: { mode: "enforce" }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().mode).toBe("enforce");
    expect(response.json().updatedBy).toBe("admin@gatekeeper.local");
    expect(deps.platformConfigs.saveMode).toHaveBeenCalledWith("enforce", "admin@gatekeeper.local");
  });

  it("approves artifacts for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "POST",
      url: "/api/admin/artifacts/artifact-1/approve",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().status).toBe("approved");
    expect(deps.decisionCache.delete).toHaveBeenCalled();
    expect(deps.resolutionCache.delete).toHaveBeenCalled();
  });

  it("blocks artifacts for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "POST",
      url: "/api/admin/artifacts/artifact-1/block",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().status).toBe("blocked");
  });

  it("overrides artifact decisions for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "POST",
      url: "/api/admin/artifacts/artifact-1/override",
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "review", reason: "Needs manual review" }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().status).toBe("review");
    expect(response.json().override.reason).toBe("Needs manual review");
  });

  it("rejects refresh actions when the artifact ecosystem is disabled", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const originalFindById = deps.artifacts.findById;
    deps.features.python = false;
    deps.artifacts.findById = vi.fn(async () => ({
      id: "artifact-python-1",
      catalogKey: "python:requests:2.32.3",
      identifier: { type: "python" as const, name: "requests", version: "2.32.3" },
      metadata: {}
    }));

    const response = await app.inject({
      method: "POST",
      url: "/api/admin/artifacts/artifact-python-1/refresh-metadata",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(404);

    deps.features.python = true;
    deps.artifacts.findById = originalFindById;
  });

  it("rejects approval actions when the artifact ecosystem is disabled", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const originalFindById = deps.artifacts.findById;
    deps.features.docker = false;
    deps.artifacts.findById = vi.fn(async () => ({
      id: "artifact-docker-1",
      catalogKey: "docker:library/nginx:sha256:deadbeef",
      identifier: { type: "docker" as const, name: "library/nginx", tag: "latest", digest: "sha256:deadbeef" },
      metadata: {}
    }));

    const response = await app.inject({
      method: "POST",
      url: "/api/admin/artifacts/artifact-docker-1/approve",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(404);

    deps.features.docker = true;
    deps.artifacts.findById = originalFindById;
  });

  it("reviews approval requests for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "POST",
      url: "/api/admin/requests/request-1/review",
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "approved", reviewComment: "Approved for delivery" }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().request.status).toBe("approved");
    expect(response.json().artifactDecision.status).toBe("approved");
  });

  it("refreshes metadata for admin users", async () => {
    const token = app.jwt.sign({ email: "admin@gatekeeper.local", role: "admin" });
    const response = await app.inject({
      method: "POST",
      url: "/api/admin/artifacts/artifact-1/refresh-metadata",
      headers: { authorization: `Bearer ${token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().artifactId).toBe("artifact-1");
    expect(response.json().ecosystem).toBe("npm");
    expect(response.json().refreshed).toBe(true);
    expect(response.json().resolvedReference).toBe("4.17.21");
    expect(response.json().analysisEnqueued).toBe(true);
  });

  it("validates login payloads", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "bad-email", password: "" }
    });
    expect(response.statusCode).toBe(500);
  });

  it("resolves npm packages", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/resolve/npm/lodash?range=%5E4.17.0"
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().resolution.resolvedVersion).toBe("4.17.21");
  });

  it("analyzes artifacts through the compatibility endpoint", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/artifacts/analyze",
      payload: { name: "lodash", version: "4.17.21" }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().artifactId).toBe("artifact-1");
    expect(response.json().ecosystem).toBe("npm");
    expect(response.json().decision.status).toBe("approved");
    expect(response.json().analysisSummary.source).toBeDefined();
  });

  it("resolves python packages into persisted artifact decisions", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/resolve/python/requests/2.32.3?pythonVersion=3.11&platform=linux-x86_64"
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().resolution.file.kind).toBe("wheel");
    expect(response.json().decision.status).toBe("approved");
  });

  it("resolves docker repositories into digest-aware artifact decisions", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/resolve/docker/library/nginx?tag=latest"
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().resolution.digest).toBe("sha256:docker");
    expect(response.json().decision.status).toBe("approved");
  });
});
