import type { DecisionStatus, GatekeeperMode, RiskReason, ScoreBreakdown } from "@gatekeeper/domain";

export interface ResolveDecisionDto {
  status: DecisionStatus;
  effectiveStatus: DecisionStatus;
  mode: GatekeeperMode;
  score: number;
  source: string;
  breakdown: ScoreBreakdown;
  reasons: RiskReason[];
}

export interface NpmResolutionDto {
  packageName: string;
  resolvedVersion: string;
  strategy: string;
}

export interface PythonResolvedFileDto {
  name: string;
  kind: "wheel" | "sdist";
  version?: string;
  platform?: string;
  requiresPython?: string;
  yanked?: boolean;
}

export interface PythonResolutionDto {
  packageName: string;
  resolvedVersion: string;
  strategy: string;
  file: PythonResolvedFileDto | null;
}

export interface DockerResolutionDto {
  repository: string;
  tag: string;
  digest: string;
  strategy: string;
}

export interface NpmResolveResponseDto {
  ecosystem: "npm";
  artifactId: string | null;
  requestedRange: string | null;
  resolution: NpmResolutionDto | null;
  decision: ResolveDecisionDto | null;
}

export interface PythonResolveResponseDto {
  ecosystem: "python";
  artifactId: string;
  requestedVersion: string;
  resolution: PythonResolutionDto | null;
  decision: ResolveDecisionDto;
}

export interface DockerResolveResponseDto {
  ecosystem: "docker";
  artifactId: string;
  requestedTag: string;
  resolution: DockerResolutionDto | null;
  decision: ResolveDecisionDto;
}
