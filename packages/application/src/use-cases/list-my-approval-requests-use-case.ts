import type { ApprovalRequestViewDto } from "../dto/approval-request-view.js";
import type { ArtifactRepository } from "../ports/artifact-repository.js";
import type { ApprovalRequestRepository } from "../ports/approval-request-repository.js";
import type { CurrentUserProvider } from "../ports/current-user-provider.js";
import { indexArtifactLatestStates } from "../services/artifact-latest-state-mapper.js";
import { toApprovalRequestViewDto } from "../services/approval-request-view-mapper.js";

export class ListMyApprovalRequestsUseCase {
  constructor(
    private readonly requests: ApprovalRequestRepository,
    private readonly artifacts: ArtifactRepository,
    private readonly currentUser: CurrentUserProvider
  ) {}

  async execute(): Promise<ApprovalRequestViewDto[]> {
    const user = await this.currentUser.getCurrentUser();
    const requests = await this.requests.listByRequestedBy(user.email);
    const artifacts = await this.artifacts.listLatestStatesByIds(
      [...new Set(requests.map((request) => request.artifactId))]
    );
    const catalog = indexArtifactLatestStates(artifacts);
    return requests.map((request) => toApprovalRequestViewDto(request, catalog[request.artifactId]));
  }
}
