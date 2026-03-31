import type {
  AnalyzeArtifactResult,
  ApprovalRequestReviewResult,
  ApprovalRequestView,
  ArtifactAdminDecision,
  ArtifactDetails,
  ArtifactListItem,
  ArtifactListResponse,
  AuthSession,
  AuthUser,
  DashboardMetrics,
  DashboardRecentRequest,
  DashboardRiskyArtifact,
  HealthStatus,
  PlatformConfig,
  RefreshArtifactMetadataResult,
  ScoringConfigSnapshot,
  ScoringConfigView
} from "./contracts";

export type {
  AnalyzeArtifactResult,
  ApprovalRequestReviewResult,
  ApprovalRequestView,
  ArtifactAdminDecision,
  ArtifactDetails,
  ArtifactListItem,
  ArtifactListResponse,
  AuthSession,
  AuthUser,
  DashboardMetrics,
  DashboardRecentRequest,
  DashboardRiskyArtifact,
  HealthStatus,
  PlatformConfig,
  RefreshArtifactMetadataResult,
  ScoringConfigSnapshot,
  ScoringConfigView
};

export const emptyScoringConfigSnapshot = (): ScoringConfigSnapshot => ({
  version: 0,
  createdBy: null,
  createdAt: null,
  weights: {
    vulnerabilities: 0,
    supplyChain: 0,
    provenance: 0,
    freshness: 0,
    maintenance: 0,
    reputation: 0,
    hygiene: 0
  },
  thresholds: {
    warn: 0,
    review: 0,
    block: 0
  }
});

export const emptyScoringConfigView = (): ScoringConfigView => ({
  active: emptyScoringConfigSnapshot(),
  history: [],
  insights: emptyScoringInsights()
});

const emptyScoringInsights = (): ScoringConfigView["insights"] => ({
  preview: {
    sampleSize: 0,
    approved: 0,
    warn: 0,
    review: 0,
    blocked: 0
  },
  commonPenalties: [],
  criteriaImpact: {
    vulnerabilities: 0,
    supplyChain: 0,
    provenance: 0,
    freshness: 0,
    maintenance: 0,
    reputation: 0,
    hygiene: 0
  }
});

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000";
const sessionStorageKey = "gatekeeper-session";

export const readStoredAuthSession = (): AuthSession | null => {
  const raw = localStorage.getItem(sessionStorageKey);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    localStorage.removeItem(sessionStorageKey);
    return null;
  }
};

export const writeStoredAuthSession = (session: AuthSession) => {
  localStorage.setItem(sessionStorageKey, JSON.stringify(session));
};

export const clearStoredAuthSession = () => {
  localStorage.removeItem(sessionStorageKey);
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${apiBaseUrl}${path}`, init);
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
};

const authHeader = () => ({
  Authorization: `Bearer ${readStoredAuthSession()?.token ?? ""}`
});

const postJson = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeader()
    },
    body: JSON.stringify(body)
  });

const putJson = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeader()
    },
    body: JSON.stringify(body)
  });

export const api = {
  login: (email: string, password: string) => postJson<AuthSession>("/api/auth/login", { email, password }),
  getSession: () => request<AuthUser>("/api/auth/session", { headers: authHeader() }),
  getPlatform: () => request<PlatformConfig>("/api/platform"),
  updatePlatformMode: (mode: PlatformConfig["mode"]) =>
    putJson<PlatformConfig>("/api/admin/platform", { mode }),
  getHealth: () => request<HealthStatus>("/health"),
  getArtifacts: (params?: URLSearchParams) =>
    request<ArtifactListResponse>(`/api/artifacts${params ? `?${params}` : ""}`),
  getArtifact: (id: string) => request<ArtifactDetails>(`/api/artifacts/${id}`),
  analyzeArtifact: (name: string, version?: string) =>
    postJson<AnalyzeArtifactResult>("/api/artifacts/analyze", { name, version }),
  createRequest: (artifactId: string, reason: string) =>
    postJson<ApprovalRequestView>("/api/requests", { artifactId, reason }),
  getDashboard: () => request<DashboardMetrics>("/api/dashboard"),
  getRequests: () => request<ApprovalRequestView[]>("/api/requests"),
  getMyRequests: () => request<ApprovalRequestView[]>("/api/requests/mine", { headers: authHeader() }),
  getScoring: () => request<ScoringConfigView>("/api/admin/scoring", { headers: authHeader() }),
  updateScoring: (payload: ScoringConfigSnapshot) =>
    putJson<ScoringConfigSnapshot>("/api/admin/scoring", {
      weights: payload.weights,
      thresholds: payload.thresholds
    }),
  refreshMetadata: (artifactId: string) =>
    postJson<RefreshArtifactMetadataResult | null>(`/api/admin/artifacts/${artifactId}/refresh-metadata`, {}),
  approveArtifact: (artifactId: string) =>
    postJson<ArtifactAdminDecision>(`/api/admin/artifacts/${artifactId}/approve`, {}),
  blockArtifact: (artifactId: string) =>
    postJson<ArtifactAdminDecision>(`/api/admin/artifacts/${artifactId}/block`, {}),
  overrideArtifact: (artifactId: string, status: "approved" | "warn" | "review" | "blocked", reason: string) =>
    postJson<ArtifactAdminDecision>(`/api/admin/artifacts/${artifactId}/override`, { status, reason }),
  reviewRequest: (id: string, status: "approved" | "rejected", reviewComment: string) =>
    postJson<ApprovalRequestReviewResult>(`/api/admin/requests/${id}/review`, { status, reviewComment })
};

const emptyDashboardEcosystems: DashboardMetrics["ecosystems"] = [
  { type: "npm", total: 0, risky: 0, blocked: 0, pendingScans: 0 },
  { type: "python", total: 0, risky: 0, blocked: 0, pendingScans: 0 },
  { type: "docker", total: 0, risky: 0, blocked: 0, pendingScans: 0 }
];

const emptyDashboardScanStatuses: DashboardMetrics["scanStatuses"] = {
  pending: 0,
  completed: 0,
  unavailable: 0
};

const emptyDashboardRequestMetrics: DashboardMetrics["requests"] = {
  pending: 0,
  approved: 0,
  rejected: 0
};

export const emptyDashboardMetrics = (): DashboardMetrics => ({
  totalArtifacts: 0,
  approved: 0,
  warned: 0,
  blocked: 0,
  wouldBlockInEnforce: 0,
  ecosystems: emptyDashboardEcosystems,
  scanStatuses: emptyDashboardScanStatuses,
  requests: emptyDashboardRequestMetrics,
  recentRiskyArtifacts: [],
  attentionRequiredArtifacts: [],
  wouldBlockArtifacts: [],
  recentRequests: []
});

export const emptyHealthStatus = (): HealthStatus => ({
  status: "degraded",
  checks: {
    database: false,
    redis: false,
    scheduler: false,
    trivy: "unavailable"
  }
});

export const emptyPlatformConfig = (): PlatformConfig => ({
  mode: "observation",
  features: {
    npm: true,
    python: true,
    docker: true
  },
  updatedAt: null,
  updatedBy: null
});
