import type { ApprovalRequestViewDto } from "../dto/approval-request-view.js";
import type { ArtifactRepository } from "../ports/artifact-repository.js";
import type { ApprovalRequestRepository } from "../ports/approval-request-repository.js";
import { indexArtifactLatestStates } from "../services/artifact-latest-state-mapper.js";
import { toApprovalRequestViewDto } from "../services/approval-request-view-mapper.js";

export class ListApprovalRequestsUseCase {
  constructor(
    private readonly requests: ApprovalRequestRepository,
    private readonly artifacts: ArtifactRepository
  ) {}

  async execute(): Promise<ApprovalRequestViewDto[]> {
    const requests = await this.requests.list();
    const artifacts = await this.artifacts.listLatestStatesByIds(
      [...new Set(requests.map((request) => request.artifactId))]
    );
    const catalog = indexArtifactLatestStates(artifacts);
    return requests.map((request) => toApprovalRequestViewDto(request, catalog[request.artifactId]));
  }
}
