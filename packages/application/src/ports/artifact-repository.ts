import type { Artifact, ArtifactDecision } from "@gatekeeper/domain";
import type { ArtifactLatestStateDto } from "../dto/artifact-latest-state.js";

export interface ArtifactSearchQuery {
  type?: string;
  status?: string;
  term?: string;
  version?: string;
  minScore?: number;
  maxScore?: number;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  page?: number;
}

export interface ArtifactSearchResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ArtifactWithLatestDecision {
  artifact: Artifact;
  decision: ArtifactDecision | null;
}

export interface ArtifactRepository {
  findById(id: string): Promise<Artifact | null>;
  findLatestStateById(id: string): Promise<ArtifactLatestStateDto | null>;
  findByCatalogKey(catalogKey: string): Promise<Artifact | null>;
  save(input: Omit<Artifact, "id"> & { id?: string }): Promise<Artifact>;
  search(query: ArtifactSearchQuery): Promise<Artifact[]>;
  searchPage(query: ArtifactSearchQuery): Promise<ArtifactSearchResult<Artifact>>;
  searchPageLatestState(
    query: ArtifactSearchQuery
  ): Promise<ArtifactSearchResult<ArtifactLatestStateDto>>;
  searchPageWithLatestDecision(
    query: ArtifactSearchQuery
  ): Promise<ArtifactSearchResult<ArtifactWithLatestDecision>>;
  listLatestStatesByIds(ids: string[]): Promise<ArtifactLatestStateDto[]>;
  listLatestStates(query?: ArtifactSearchQuery): Promise<ArtifactLatestStateDto[]>;
  listWithLatestDecision(query?: ArtifactSearchQuery): Promise<ArtifactWithLatestDecision[]>;
}

export interface DecisionRepository {
  findLatestByArtifactId(artifactId: string): Promise<ArtifactDecision | null>;
  findLatestByArtifactIds(artifactIds: string[]): Promise<Record<string, ArtifactDecision>>;
  listByArtifactId(artifactId: string): Promise<ArtifactDecision[]>;
  save(decision: ArtifactDecision): Promise<ArtifactDecision>;
}
