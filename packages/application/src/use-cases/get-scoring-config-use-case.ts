import type { ScoringConfigViewDto } from "../dto/scoring-config-view.js";
import type { ArtifactRepository } from "../ports/artifact-repository.js";
import type { ScoringConfigRepository } from "../ports/scoring-config-repository.js";
import { emptyCriteriaImpact, toScoringConfigViewDto } from "../services/scoring-config-mapper.js";

export class GetScoringConfigUseCase {
  constructor(
    private readonly scoringConfigs: ScoringConfigRepository,
    private readonly artifacts?: ArtifactRepository
  ) {}

  async execute(): Promise<ScoringConfigViewDto> {
    const [active, history, states] = await loadScoringContext(this.scoringConfigs, this.artifacts);
    return toScoringConfigViewDto({ active, history, insights: buildInsights(states) });
  }
}

const loadScoringContext = (
  scoringConfigs: ScoringConfigRepository,
  artifacts?: ArtifactRepository
) =>
  Promise.all([
    scoringConfigs.getActive(),
    scoringConfigs.listVersions(),
    artifacts?.listLatestStates() ?? Promise.resolve([])
  ]);

const buildInsights = (
  states: Awaited<ReturnType<NonNullable<ArtifactRepository["listLatestStates"]>>>
): ScoringConfigViewDto["insights"] => {
  const penaltyCounts = new Map<string, { code: string; message: string; count: number; blocking: boolean }>();
  const criteriaImpact = emptyCriteriaImpact();

  states.forEach((state) => registerInsight(state, penaltyCounts, criteriaImpact));

  return {
    preview: buildPreview(states),
    commonPenalties: [...penaltyCounts.values()].sort((left, right) => right.count - left.count).slice(0, 5),
    criteriaImpact
  };
};

const buildPreview = (
  states: Awaited<ReturnType<NonNullable<ArtifactRepository["listLatestStates"]>>>
): ScoringConfigViewDto["insights"]["preview"] => {
  const preview = emptyPreview();
  states.forEach((state) => registerPreviewState(preview, state.decision?.effectiveStatus));
  return preview;
};

const emptyPreview = (): ScoringConfigViewDto["insights"]["preview"] => ({
  sampleSize: 0,
  approved: 0,
  warn: 0,
  review: 0,
  blocked: 0
});

const registerPreviewState = (
  preview: ScoringConfigViewDto["insights"]["preview"],
  status: "approved" | "warn" | "review" | "blocked" | undefined
) => {
  preview.sampleSize += 1;
  if ((status ?? "review") === "approved") preview.approved += 1;
  if ((status ?? "review") === "warn") preview.warn += 1;
  if ((status ?? "review") === "review") preview.review += 1;
  if ((status ?? "review") === "blocked") preview.blocked += 1;
};

const registerInsight = (
  state: Awaited<ReturnType<NonNullable<ArtifactRepository["listLatestStates"]>>>[number],
  penaltyCounts: Map<string, { code: string; message: string; count: number; blocking: boolean }>,
  criteriaImpact: ReturnType<typeof emptyCriteriaImpact>
) => {
  state.decision?.reasons.forEach((reason) => incrementPenalty(penaltyCounts, reason));
  if (!state.decision) return;
  criteriaImpact.vulnerabilities += state.decision.breakdown.vulnerabilities;
  criteriaImpact.supplyChain += state.decision.breakdown.supplyChain;
  criteriaImpact.provenance += state.decision.breakdown.provenance;
  criteriaImpact.freshness += state.decision.breakdown.freshness;
  criteriaImpact.maintenance += state.decision.breakdown.maintenance;
  criteriaImpact.reputation += state.decision.breakdown.reputation;
  criteriaImpact.hygiene += state.decision.breakdown.hygiene;
};

const incrementPenalty = (
  penaltyCounts: Map<string, { code: string; message: string; count: number; blocking: boolean }>,
  reason: { code: string; message: string; blocking: boolean }
) => {
  const current = penaltyCounts.get(reason.code);
  penaltyCounts.set(reason.code, {
    code: reason.code,
    message: reason.message,
    count: (current?.count ?? 0) + 1,
    blocking: reason.blocking
  });
};
