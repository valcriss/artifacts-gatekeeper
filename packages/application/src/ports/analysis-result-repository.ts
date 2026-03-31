export interface AnalysisResultEntry {
  artifactId: string;
  scanner: string;
  status: "completed" | "fallback" | "failed";
  errorMessage?: string;
  summary: Record<string, unknown>;
  createdAt?: string;
}

export interface AnalysisResultRepository {
  create(entry: AnalysisResultEntry): Promise<AnalysisResultEntry>;
  listByArtifactId(artifactId: string): Promise<AnalysisResultEntry[]>;
}
