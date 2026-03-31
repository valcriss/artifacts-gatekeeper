import type {
  ArtifactSearchResult,
  ArtifactRepository,
  ArtifactSearchQuery
} from "../ports/artifact-repository.js";
import type { ArtifactListItemDto } from "../dto/artifact-list-item.js";

export class SearchArtifactsUseCase {
  constructor(private readonly artifacts: ArtifactRepository) {}

  async execute(query: ArtifactSearchQuery): Promise<ArtifactSearchResult<ArtifactListItemDto>> {
    const result = await this.artifacts.searchPageLatestState(query);
    return {
      ...result,
      items: result.items
    };
  }
}
