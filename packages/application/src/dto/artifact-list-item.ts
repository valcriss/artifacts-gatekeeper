import type { ArtifactDecision } from "@gatekeeper/domain";
import type { AnalysisSummary } from "../ports/analysis-port.js";

export interface ArtifactIdentifierDto {
  type?: string;
  name: string;
  version?: string;
  tag?: string;
  digest?: string;
}

export interface ArtifactMetadataSummaryDto {
  ecosystem: string;
  version: string;
  immutableDigest: string | null;
  selectedFile?: string | null;
  selectedKind?: string | null;
  runtime?: string | null;
  platform?: string | null;
  yankedFiles?: number;
  requestedTag?: string | null;
  mediaType?: string | null;
  manifestKind?: string | null;
  manifestCount?: number | null;
  platformCount?: number | null;
  lastResolvedAt?: string | null;
  lastSuccessfulScanAt?: string | null;
}

export interface ArtifactAnalysisSummaryDto {
  source: string;
  effectiveStatus: string;
  topReasons: Array<{ code: string; message: string; blocking: boolean }>;
  scanStatus: string;
  scanner: string | null;
  resolvedVersion: string | null;
  resolvedDigest?: string | null;
  mediaType?: string | null;
  manifestKind?: string | null;
  manifestCount?: number | null;
  platformCount?: number | null;
  vulnerabilities: AnalysisSummary["vulnerabilities"] | null;
  unavailableReason: string | null;
  quarantined: boolean;
  scanHistory?: AnalysisSummary["scanHistory"] | null;
  whyBlocked?: Array<{ code: string; message: string; blocking: boolean }>;
}

export interface ArtifactListItemDto {
  id: string;
  catalogKey: string;
  displayName: string;
  createdAt: string | null;
  updatedAt: string | null;
  latestDecisionAt?: string | null;
  requestedVersionOrTag: string;
  resolvedVersionOrDigest: string | null;
  identifier: ArtifactIdentifierDto;
  metadataSummary: ArtifactMetadataSummaryDto;
  analysisSummary: ArtifactAnalysisSummaryDto;
  decision?: ArtifactDecision | null;
}
