import { expect, test, type Page, type Request, type Route } from "@playwright/test";

const guestSession = {
  token: "guest-token",
  user: {
    email: "guest@gatekeeper.local",
    role: "guest"
  }
};

const adminSession = {
  token: "admin-token",
  user: {
    email: "admin@gatekeeper.local",
    role: "admin"
  }
};

const artifactList = {
  items: [
    {
      id: "artifact-1",
      catalogKey: "npm:lodash:4.17.21",
      displayName: "lodash@4.17.21",
      createdAt: "2026-03-31T10:00:00.000Z",
      updatedAt: "2026-03-31T12:00:00.000Z",
      latestDecisionAt: "2026-03-31T12:00:00.000Z",
      requestedVersionOrTag: "4.17.21",
      resolvedVersionOrDigest: "4.17.21",
      identifier: { type: "npm", name: "lodash", version: "4.17.21" },
      metadataSummary: { ecosystem: "npm", version: "4.17.21", immutableDigest: null },
      analysisSummary: {
        source: "analysis",
        effectiveStatus: "warn",
        topReasons: [],
        scanStatus: "completed",
        scanner: "trivy",
        resolvedVersion: "4.17.21",
        vulnerabilities: { critical: 0, high: 1, medium: 0, low: 0 },
        unavailableReason: null,
        quarantined: false
      },
      decision: {
        artifactId: "artifact-1",
        status: "warn",
        effectiveStatus: "warn",
        mode: "observation",
        score: 52,
        breakdown: {
          vulnerabilities: 25,
          supplyChain: 5,
          provenance: 5,
          freshness: 5,
          maintenance: 4,
          reputation: 4,
          hygiene: 4
        },
        reasons: [],
        source: "analysis"
      }
    }
  ],
  total: 1,
  page: 1,
  limit: 12
};

const artifactDetails = {
  ...artifactList.items[0],
  decisionHistory: [artifactList.items[0].decision],
  approvalHistory: [],
  overrideHistory: [],
  analysisHistory: [],
  auditTrail: [],
  artifactFiles: []
};

const disabledDockerArtifactDetails = {
  id: "artifact-docker-1",
  catalogKey: "docker:library/nginx:sha256:deadbeef",
  displayName: "library/nginx:latest",
  createdAt: "2026-03-31T09:00:00.000Z",
  updatedAt: "2026-03-31T11:00:00.000Z",
  latestDecisionAt: "2026-03-31T11:00:00.000Z",
  requestedVersionOrTag: "latest",
  resolvedVersionOrDigest: "sha256:deadbeef",
  identifier: {
    type: "docker",
    name: "library/nginx",
    tag: "latest",
    digest: "sha256:deadbeef"
  },
  metadataSummary: {
    ecosystem: "docker",
    requestedTag: "latest",
    immutableDigest: "sha256:deadbeef",
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    manifestKind: "manifest",
    manifestCount: 1,
    platformCount: 1,
    lastResolvedAt: "2026-03-31T11:00:00.000Z",
    lastSuccessfulScanAt: "2026-03-31T11:00:00.000Z"
  },
  analysisSummary: {
    source: "analysis",
    effectiveStatus: "review",
    topReasons: [],
    scanStatus: "completed",
    scanner: "trivy",
    resolvedDigest: "sha256:deadbeef",
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    manifestKind: "manifest",
    manifestCount: 1,
    platformCount: 1,
    vulnerabilities: { critical: 0, high: 0, medium: 0, low: 0 },
    unavailableReason: null,
    quarantined: false,
    whyBlocked: []
  },
  decision: {
    artifactId: "artifact-docker-1",
    status: "review",
    effectiveStatus: "review",
    mode: "observation",
    score: 61,
    breakdown: {
      vulnerabilities: 10,
      supplyChain: 10,
      provenance: 10,
      freshness: 10,
      maintenance: 8,
      reputation: 7,
      hygiene: 6
    },
    reasons: [],
    source: "analysis"
  },
  decisionHistory: [],
  approvalHistory: [],
  overrideHistory: [],
  analysisHistory: [],
  auditTrail: [],
  artifactFiles: []
};

const scoringConfig = {
  active: {
    version: 1,
    createdBy: "admin@gatekeeper.local",
    createdAt: "2026-03-31T10:00:00.000Z",
    weights: {
      vulnerabilities: 25,
      supplyChain: 20,
      provenance: 15,
      freshness: 10,
      maintenance: 10,
      reputation: 10,
      hygiene: 10
    },
    thresholds: {
      warn: 40,
      review: 60,
      block: 80
    }
  },
  history: [],
  insights: {
    preview: {
      sampleSize: 1,
      approved: 0,
      warn: 1,
      review: 0,
      blocked: 0
    },
    commonPenalties: [
      {
        code: "high-vulnerability",
        message: "lodash@4.17.21 has 1 high vulnerabilities",
        count: 1,
        blocking: false
      }
    ],
    criteriaImpact: {
      vulnerabilities: 25,
      supplyChain: 5,
      provenance: 5,
      freshness: 5,
      maintenance: 4,
      reputation: 4,
      hygiene: 4
    }
  }
};

const platformConfig = {
  mode: "observation",
  features: {
    npm: true,
    python: true,
    docker: false
  }
};

const dashboard = {
  totalArtifacts: 1,
  approved: 0,
  warned: 1,
  blocked: 0,
  wouldBlockInEnforce: 0,
  ecosystems: [
    { type: "npm", total: 1, risky: 1, blocked: 0, pendingScans: 0 },
    { type: "python", total: 0, risky: 0, blocked: 0, pendingScans: 0 },
    { type: "docker", total: 0, risky: 0, blocked: 0, pendingScans: 0 }
  ],
  scanStatuses: { pending: 0, completed: 1, unavailable: 0 },
  requests: { pending: 1, approved: 0, rejected: 0 },
  recentRiskyArtifacts: [],
  attentionRequiredArtifacts: [],
  wouldBlockArtifacts: [],
  recentRequests: []
};

let currentSession = adminSession;

const okHealth = {
  status: "ok",
  checks: { database: true, redis: true, scheduler: true, trivy: "enabled" }
};

const requestList = [
  {
    id: "request-1",
    artifactId: "artifact-1",
    requestedBy: "guest@gatekeeper.local",
    reason: "Need this dependency",
    status: "pending",
    artifact: {
      id: "artifact-1",
      catalogKey: "npm:lodash:4.17.21",
      type: "npm",
      displayName: "lodash@4.17.21",
      requestedVersionOrTag: "4.17.21",
      resolvedVersionOrDigest: "4.17.21",
      effectiveStatus: "warn",
      scanStatus: "completed"
    }
  }
];

const fulfillJson = (route: Route, json: unknown) => route.fulfill({ json });

const handlePlatformUpdateRoute = async (route: Route) => {
  const body = route.request().postDataJSON() as { mode: "observation" | "warn" | "enforce" };
  platformConfig.mode = body.mode;
  await fulfillJson(route, {
    ...platformConfig,
    updatedAt: "2026-03-31T13:00:00.000Z",
    updatedBy: "admin@gatekeeper.local"
  });
};

const adminArtifactOverrideResponse = {
  status: "review",
  artifactId: "artifact-1",
  override: { reason: "Needs review" }
};

const staticRouteMocks: Array<[string, unknown]> = [
  ["**/api/platform", platformConfig],
  ["**/health", okHealth],
  ["**/api/dashboard", dashboard],
  ["**/api/artifacts?**", artifactList],
  ["**/api/artifacts/artifact-1", artifactDetails],
  ["**/api/artifacts/artifact-docker-1", disabledDockerArtifactDetails],
  ["**/api/requests/mine", requestList],
  ["**/api/admin/artifacts/artifact-1/approve", { status: "approved", artifactId: "artifact-1" }],
  ["**/api/admin/artifacts/artifact-1/block", { status: "blocked", artifactId: "artifact-1" }],
  ["**/api/admin/artifacts/artifact-1/override", adminArtifactOverrideResponse],
  ["**/api/admin/artifacts/artifact-docker-1/approve", { status: "approved", artifactId: "artifact-docker-1" }],
  ["**/api/admin/artifacts/artifact-docker-1/block", { status: "blocked", artifactId: "artifact-docker-1" }],
  ["**/api/admin/artifacts/artifact-docker-1/override", { status: "review", artifactId: "artifact-docker-1" }],
  ["**/api/admin/requests/request-1/review", { request: { ...requestList[0], status: "approved" } }]
];

const registerRoutes = async (page: Page) => {
  currentSession = adminSession;
  for (const [url, json] of staticRouteMocks) {
    await page.route(url, async (route) => fulfillJson(route, json));
  }
  await page.route("**/api/auth/session", async (route) => fulfillJson(route, currentSession.user));
  await page.route("**/api/requests", handleRequestsRoute);
  await page.route("**/api/auth/login", handleLoginRoute);
  await page.route("**/api/admin/scoring", handleScoringRoute);
  await page.route("**/api/admin/platform", handlePlatformUpdateRoute);
};

const handleRequestsRoute = async (route: Route, request: Request) => {
  if (request.method() === "POST") {
    return route.fulfill({
      json: {
        id: "request-1",
        artifactId: "artifact-1",
        requestedBy: "guest@gatekeeper.local",
        reason: "Need this dependency",
        status: "pending"
      }
    });
  }
  return route.fulfill({ json: requestList });
};

const handleLoginRoute = async (route: Route, request: Request) => {
  const body = request.postDataJSON() as { email: string };
  currentSession = body.email.startsWith("admin") ? adminSession : guestSession;
  await route.fulfill({ json: currentSession });
};

const handleScoringRoute = async (route: Route, request: Request) => {
  if (request.method() === "PUT") return route.fulfill({ json: scoringConfig.active });
  return route.fulfill({ json: scoringConfig });
};

test.beforeEach(async ({ page }) => {
  await registerRoutes(page);
});

test("guest can open detail and submit a request", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Email").fill("guest@gatekeeper.local");
  await page.getByPlaceholder("Password").fill("guest123");
  await page.getByRole("button", { name: "Login" }).click();
  await page.goto("/artifacts");
  await page.getByRole("link", { name: "lodash@4.17.21" }).click();
  await page.getByPlaceholder("Explain why this artifact should be allowed").fill("Need this dependency");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByText("Request submitted")).toBeVisible();
});

test("admin can review request and update scoring", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use demo admin" }).click();
  await page.getByRole("button", { name: "Login" }).click();
  await page.goto("/requests");
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Request approved")).toBeVisible();
  await page.goto("/scoring");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Configuration saved")).toBeVisible();
});

test("admin can update platform mode, filter by score range, and act from artifact details", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use demo admin" }).click();
  await page.getByRole("button", { name: "Login" }).click();
  await page.locator("select").first().selectOption("warn");
  await page.getByRole("button", { name: "Update mode" }).click();
  await expect(page.getByText("Platform mode updated to warn.")).toBeVisible();

  await page.goto("/artifacts");
  await page.getByPlaceholder("Minimum score").fill("40");
  await page.getByPlaceholder("Maximum score").fill("80");
  await page.getByRole("link", { name: "lodash@4.17.21" }).click();
  await page.getByRole("button", { name: "Approve" }).click();
});

test("guest only sees personal requests and admin routes redirect", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use demo guest" }).click();
  await page.getByRole("button", { name: "Login" }).click();
  await page.goto("/requests");
  await expect(page.getByText("My requests")).toBeVisible();
  await page.goto("/scoring");
  await expect(page).toHaveURL(/authMessage=Admin%20access%20required/);
  await expect(page.getByText("Admin access required")).toBeVisible();
  await page.goto("/admin/artifacts");
  await expect(page).toHaveURL(/authMessage=Admin%20access%20required/);
});

test("disabled ecosystem stays visible in data but is not actionable", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use demo admin" }).click();
  await page.getByRole("button", { name: "Login" }).click();
  await page.goto("/artifacts/artifact-docker-1");
  await expect(page.getByText("Ecosystem enabled: no")).toBeVisible();
  await expect(page.getByText("Actions are unavailable because this ecosystem is currently disabled.")).toBeVisible();
  await expect(page.getByText("Requests are unavailable because this ecosystem is currently disabled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Block" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Apply override" })).toBeDisabled();
});
