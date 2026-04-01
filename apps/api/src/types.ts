import type {
  AuthenticationPort,
  AnalysisResultRepository,
  ArtifactAnalysisPort,
  ArtifactFileRepository,
  ArtifactRepository,
  ApprovalRequestRepository,
  AuditLogRepository,
  HealthCheckPort,
  JobSchedulerPort,
  PlatformConfigRepository,
  OverrideDecisionRepository,
  DecisionCachePort,
  DecisionRepository,
  MetadataCachePort,
  DockerRegistryPort,
  NpmRegistryPort,
  PythonRegistryPort,
  ResolutionCachePort,
  ScoringConfigRepository
} from "@gatekeeper/application";

export interface SessionTokenService {
  sign(user: { email: string; role: "guest" | "admin" }): Promise<string>;
}

export interface ApiDependencies {
  artifacts: ArtifactRepository;
  artifactFiles: ArtifactFileRepository;
  decisions: DecisionRepository;
  requests: ApprovalRequestRepository;
  analyses: AnalysisResultRepository;
  overrides: OverrideDecisionRepository;
  scoringConfigs: ScoringConfigRepository;
  auditLogs: AuditLogRepository;
  metadataCache: MetadataCachePort;
  decisionCache: DecisionCachePort;
  resolutionCache: ResolutionCachePort;
  npmRegistry: NpmRegistryPort;
  pythonRegistry: PythonRegistryPort;
  dockerRegistry: DockerRegistryPort;
  scheduler: JobSchedulerPort;
  platformConfigs: PlatformConfigRepository;
  authService: AuthenticationPort;
  sessionTokens: SessionTokenService;
  health: HealthCheckPort;
  npmAnalyzer?: ArtifactAnalysisPort;
  mode: "observation" | "warn" | "enforce";
  features: {
    npm: boolean;
    python: boolean;
    docker: boolean;
  };
}
