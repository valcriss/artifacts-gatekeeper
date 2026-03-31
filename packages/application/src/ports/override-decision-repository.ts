import type { DecisionStatus } from "@gatekeeper/domain";

export interface OverrideDecisionEntry {
  artifactId: string;
  status: DecisionStatus;
  reason: string;
  createdBy: string;
  createdAt?: string;
}

export interface OverrideDecisionRepository {
  create(entry: OverrideDecisionEntry): Promise<OverrideDecisionEntry>;
  listByArtifactId(artifactId: string): Promise<OverrideDecisionEntry[]>;
}
