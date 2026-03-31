export type OciManifestKind = "manifest" | "index" | "unknown";

export interface DigestScanHistory {
  totalScans: number;
  successfulScans: number;
  lastScanAt?: string;
  lastSuccessfulScanAt?: string;
}

export interface AnalysisSummary {
  status: "completed" | "unavailable";
  scanner: "trivy" | "python-policy" | "docker-policy";
  source: "trivy" | "python-policy" | "docker-policy";
  resolvedVersion?: string;
  resolvedDigest?: string;
  mediaType?: string;
  manifestKind?: OciManifestKind;
  manifestCount?: number;
  platformCount?: number;
  vulnerabilities: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  quarantined: boolean;
  unavailableReason?: string;
  scanHistory?: DigestScanHistory;
}

export interface ArtifactAnalysisInput {
  vulnerabilities: number;
  supplyChain: number;
  provenance: number;
  freshness: number;
  maintenance: number;
  reputation: number;
  hygiene: number;
  malicious?: boolean;
  quarantined?: boolean;
  analysisSummary?: AnalysisSummary;
  reasons: Array<{
    code: string;
    message: string;
    blocking: boolean;
  }>;
}

export interface ArtifactAnalysisPort {
  analyze(identifier: {
    type: string;
    name: string;
    version?: string;
  }): Promise<ArtifactAnalysisInput>;
}

export interface DockerArtifactAnalysisPort {
  analyze(input: {
    repository: string;
    tag: string;
    digest: string;
    mediaType?: string;
    manifestKind?: OciManifestKind;
    manifestCount?: number;
    platformCount?: number;
  }): Promise<AnalysisSummary>;
}
