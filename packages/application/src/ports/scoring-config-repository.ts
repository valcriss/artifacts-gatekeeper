import type { ScoringPolicy } from "@gatekeeper/domain";

export interface VersionedScoringPolicy {
  version: number;
  createdBy?: string;
  createdAt?: string;
  policy: ScoringPolicy;
}

export interface ScoringConfigRepository {
  getActive(): Promise<VersionedScoringPolicy>;
  listVersions(): Promise<VersionedScoringPolicy[]>;
  save(policy: ScoringPolicy, createdBy: string): Promise<VersionedScoringPolicy>;
}
