export type ArtifactType = "npm" | "python" | "docker";
export type GatekeeperMode = "observation" | "warn" | "enforce";
export type DecisionStatus = "approved" | "warn" | "review" | "blocked";

export interface ArtifactIdentifier {
  type: ArtifactType;
  name: string;
  version?: string;
  tag?: string;
  digest?: string;
}

export interface Artifact {
  id: string;
  catalogKey: string;
  identifier: ArtifactIdentifier;
  metadata: Record<string, unknown>;
}

export interface ArtifactVersion {
  version: string;
  publishedAt?: string;
  yanked?: boolean;
}

export interface ArtifactFile {
  name: string;
  version?: string;
  kind: "wheel" | "sdist" | "image";
  platform?: string;
  requiresPython?: string;
  yanked?: boolean;
  digest?: string;
}

export interface RiskReason {
  code: string;
  message: string;
  blocking: boolean;
}

export interface ScoreBreakdown {
  vulnerabilities: number;
  supplyChain: number;
  provenance: number;
  freshness: number;
  maintenance: number;
  reputation: number;
  hygiene: number;
}

export interface ScoringPolicy {
  weights: ScoreBreakdown;
  thresholds: {
    warn: number;
    review: number;
    block: number;
  };
}

export interface ArtifactDecision {
  artifactId: string;
  status: DecisionStatus;
  effectiveStatus: DecisionStatus;
  mode: GatekeeperMode;
  score: number;
  breakdown: ScoreBreakdown;
  reasons: RiskReason[];
  source: "analysis" | "cache" | "override" | "fallback";
}

export interface ApprovalRequest {
  id: string;
  artifactId: string;
  requestedBy: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  reviewedBy?: string;
  reviewComment?: string;
  createdAt?: string;
}

export interface OverrideDecision {
  artifactId: string;
  status: DecisionStatus;
  reason: string;
  createdBy: string;
}

export interface ResolvedArtifact {
  packageName: string;
  requestedRange?: string;
  resolvedVersion: string;
  strategy: "latest" | "compatible" | "pinned" | "digest";
  explanation?: string;
  file?: ArtifactFile;
  digest?: string;
}
