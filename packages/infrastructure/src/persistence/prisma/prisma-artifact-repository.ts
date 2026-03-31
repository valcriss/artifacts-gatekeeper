import type {
  ArtifactLatestStateDto,
  ArtifactRepository,
  ArtifactSearchQuery,
  ArtifactSearchResult,
  ArtifactWithLatestDecision
} from "@gatekeeper/application";
import { toArtifactLatestStateDto } from "@gatekeeper/application";
import type { Artifact, ArtifactDecision } from "@gatekeeper/domain";
import { Prisma, type PrismaClient } from "@prisma/client";

interface ArtifactRecord {
  id: string;
  catalogKey: string;
  type: "npm" | "python" | "docker";
  name: string;
  version: string | null;
  tag: string | null;
  digest: string | null;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}

interface ArtifactProjectionRecord extends ArtifactRecord {
  decisionStatus: "approved" | "warn" | "review" | "blocked" | null;
  decisionEffectiveStatus: "approved" | "warn" | "review" | "blocked" | null;
  decisionMode: string | null;
  decisionScore: number | null;
  decisionBreakdown: unknown;
  decisionReasons: unknown;
  decisionSource: string | null;
  decisionCreatedAt: Date | null;
}

const toIdentifier = (artifact: ArtifactRecord) => ({
  type: artifact.type,
  name: artifact.name,
  version: artifact.version ?? undefined,
  tag: artifact.tag ?? undefined,
  digest: artifact.digest ?? undefined
});

const toDomain = (artifact: ArtifactRecord): Artifact => ({
  id: artifact.id,
  catalogKey: artifact.catalogKey,
  identifier: toIdentifier(artifact),
  metadata: artifact.metadata as Record<string, unknown>
});

export class PrismaArtifactRepository implements ArtifactRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByCatalogKey(catalogKey: string) {
    const artifact = await this.prisma.artifact.findUnique({ where: { catalogKey } });
    return artifact ? toDomain(artifact) : null;
  }

  async findById(id: string) {
    const artifact = await this.prisma.artifact.findUnique({ where: { id } });
    return artifact ? toDomain(artifact) : null;
  }

  async findLatestStateById(id: string) {
    const [item] = await this.listLatestStatesByIds([id]);
    return item ?? null;
  }

  async save(input: Omit<Artifact, "id"> & { id?: string }) {
    const artifact = await this.prisma.artifact.upsert({
      where: { catalogKey: input.catalogKey },
      update: artifactUpdate(input),
      create: artifactCreate(input)
    });
    return toDomain(artifact);
  }

  async search(query: ArtifactSearchQuery) {
    const page = await this.searchPage(query);
    return page.items;
  }

  async searchPage(query: ArtifactSearchQuery): Promise<ArtifactSearchResult<Artifact>> {
    const page = await this.searchPageWithLatestDecision(query);
    return mapArtifactPage(page);
  }

  async searchPageLatestState(
    query: ArtifactSearchQuery
  ): Promise<ArtifactSearchResult<ArtifactLatestStateDto>> {
    const page = await this.searchPageWithLatestDecision(query);
    return {
      ...page,
      items: page.items.map((item) => toArtifactLatestStateDto(item))
    };
  }

  async searchPageWithLatestDecision(
    query: ArtifactSearchQuery
  ): Promise<ArtifactSearchResult<ArtifactWithLatestDecision>> {
    const pagination = readPagination(query);
    const [items, total] = await searchArtifacts(this.prisma, query, pagination);
    return {
      items: items.map(toProjection),
      total,
      page: pagination.page,
      limit: pagination.limit
    };
  }

  async listWithLatestDecision(query: ArtifactSearchQuery = {}) {
    const items = await this.prisma.$queryRaw<ArtifactProjectionRecord[]>(
      listArtifactsQuery(query)
    );
    return items.map(toProjection);
  }

  async listLatestStatesByIds(ids: string[]) {
    if (ids.length === 0) return [];
    const uniqueIds = [...new Set(ids)];
    const items = await this.prisma.$queryRaw<ArtifactProjectionRecord[]>(
      listArtifactsByIdsQuery(uniqueIds)
    );
    return items.map((item) => toArtifactLatestStateDto(toProjection(item)));
  }

  async listLatestStates(query: ArtifactSearchQuery = {}) {
    const items = await this.listWithLatestDecision(query);
    return items.map((item) => toArtifactLatestStateDto(item));
  }
}

const artifactUpdate = (input: Omit<Artifact, "id"> & { id?: string }) => ({
  type: input.identifier.type,
  name: input.identifier.name,
  version: input.identifier.version,
  tag: input.identifier.tag,
  digest: input.identifier.digest,
  metadata: input.metadata as Prisma.InputJsonValue
});

const artifactCreate = (input: Omit<Artifact, "id"> & { id?: string }) => ({
  catalogKey: input.catalogKey,
  ...artifactUpdate(input)
});

const toProjection = (artifact: ArtifactProjectionRecord): ArtifactWithLatestDecision => ({
  artifact: {
    ...toDomain(artifact),
    metadata: {
      ...(artifact.metadata as Record<string, unknown>),
      createdAt: artifact.createdAt.toISOString(),
      updatedAt: artifact.updatedAt.toISOString(),
      latestDecisionAt: artifact.decisionCreatedAt?.toISOString() ?? null
    }
  },
  decision: toDecision(artifact)
});

const toDecision = (artifact: ArtifactProjectionRecord): ArtifactDecision | null => {
  if (!artifact.decisionStatus || !artifact.decisionEffectiveStatus) return null;
  return {
    artifactId: artifact.id,
    status: artifact.decisionStatus,
    effectiveStatus: artifact.decisionEffectiveStatus,
    mode: (artifact.decisionMode ?? "observation") as ArtifactDecision["mode"],
    score: artifact.decisionScore ?? 0,
    breakdown: (artifact.decisionBreakdown ?? {}) as ArtifactDecision["breakdown"],
    reasons: (artifact.decisionReasons ?? []) as ArtifactDecision["reasons"],
    source: (artifact.decisionSource ?? "analysis") as ArtifactDecision["source"]
  };
};

const mapArtifactPage = (page: ArtifactSearchResult<ArtifactWithLatestDecision>) => ({
  ...page,
  items: page.items.map((item) => item.artifact)
});

const normalizePage = (page?: number) =>
  typeof page === "number" && page > 0 ? Math.floor(page) : 1;

const normalizeLimit = (limit?: number) => {
  if (typeof limit !== "number") return 20;
  return Math.min(100, Math.max(1, Math.floor(limit)));
};

const readPagination = (query: ArtifactSearchQuery) => {
  const page = normalizePage(query.page);
  const limit = normalizeLimit(query.limit);
  return { page, limit, offset: (page - 1) * limit };
};

const searchArtifacts = (
  prisma: PrismaClient,
  query: ArtifactSearchQuery,
  pagination: { offset: number; limit: number }
) =>
  Promise.all([
    prisma.$queryRaw<ArtifactProjectionRecord[]>(listArtifactsQuery(query, pagination)),
    countArtifacts(prisma, query)
  ]);

const countArtifacts = async (prisma: PrismaClient, query: ArtifactSearchQuery) => {
  const rows = await prisma.$queryRaw<Array<{ total: bigint | number }>>(countArtifactsQuery(query));
  const total = rows[0]?.total ?? 0;
  return Number(total);
};

const listArtifactsQuery = (
  query: ArtifactSearchQuery,
  pagination?: { offset: number; limit: number }
) => Prisma.sql`
  SELECT ${projectionColumns()}
  FROM "Artifact" a
  ${latestDecisionJoin()}
  ${whereClause(query)}
  ORDER BY a."updatedAt" DESC
  ${paginationClause(pagination)}
`;

const countArtifactsQuery = (query: ArtifactSearchQuery) => Prisma.sql`
  SELECT COUNT(*)::bigint AS total
  FROM "Artifact" a
  ${latestDecisionJoin()}
  ${whereClause(query)}
`;

const listArtifactsByIdsQuery = (ids: string[]) => Prisma.sql`
  SELECT ${projectionColumns()}
  FROM "Artifact" a
  ${latestDecisionJoin()}
  WHERE a."id" IN (${Prisma.join(ids)})
  ORDER BY a."updatedAt" DESC
`;

const latestDecisionJoin = () => Prisma.sql`
  LEFT JOIN LATERAL (
    SELECT
      d."status",
      d."effectiveStatus",
      d."mode",
      d."score",
      d."breakdown",
      d."reasons",
      d."source",
      d."createdAt"
    FROM "Decision" d
    WHERE d."artifactId" = a."id"
    ORDER BY d."createdAt" DESC
    LIMIT 1
  ) latest_decision ON true
`;

const projectionColumns = () => Prisma.sql`
  a."id",
  a."catalogKey",
  a."type",
  a."name",
  a."version",
  a."tag",
  a."digest",
  a."metadata",
  a."createdAt",
  a."updatedAt",
  latest_decision."status" AS "decisionStatus",
  latest_decision."effectiveStatus" AS "decisionEffectiveStatus",
  latest_decision."mode" AS "decisionMode",
  latest_decision."score" AS "decisionScore",
  latest_decision."breakdown" AS "decisionBreakdown",
  latest_decision."reasons" AS "decisionReasons",
  latest_decision."source" AS "decisionSource",
  latest_decision."createdAt" AS "decisionCreatedAt"
`;

const whereClause = (query: ArtifactSearchQuery) => {
  const filters = buildFilters(query);
  if (filters.length === 0) return Prisma.sql``;
  return Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`;
};

const buildFilters = (query: ArtifactSearchQuery) =>
  [
    typeFilter(query.type),
    termFilter(query.term),
    versionFilter(query.version),
    statusFilter(query.status),
    minScoreFilter(query.minScore),
    maxScoreFilter(query.maxScore),
    dateFromFilter(query.dateFrom),
    dateToFilter(query.dateTo)
  ].filter(isSql);

const typeFilter = (type?: string) =>
  isArtifactType(type) ? Prisma.sql`a."type" = CAST(${type} AS "ArtifactType")` : null;

const termFilter = (term?: string) => {
  if (!term) return null;
  const value = `%${escapeLike(term)}%`;
  return Prisma.sql`(
    a."name" ILIKE ${value} ESCAPE '\'
    OR COALESCE(a."version", '') ILIKE ${value} ESCAPE '\'
    OR COALESCE(a."tag", '') ILIKE ${value} ESCAPE '\'
    OR COALESCE(a."digest", '') ILIKE ${value} ESCAPE '\'
    OR a."catalogKey" ILIKE ${value} ESCAPE '\'
  )`;
};

const versionFilter = (version?: string) => {
  if (!version) return null;
  return Prisma.sql`(
    LOWER(COALESCE(a."version", '')) = LOWER(${version})
    OR LOWER(COALESCE(a."tag", '')) = LOWER(${version})
    OR LOWER(COALESCE(a."digest", '')) = LOWER(${version})
  )`;
};

const statusFilter = (status?: string) =>
  isDecisionStatus(status)
    ? Prisma.sql`latest_decision."effectiveStatus" = CAST(${status} AS "DecisionStatus")`
    : null;

const minScoreFilter = (minScore?: number) =>
  typeof minScore === "number" ? Prisma.sql`latest_decision."score" >= ${minScore}` : null;

const maxScoreFilter = (maxScore?: number) =>
  typeof maxScore === "number" ? Prisma.sql`latest_decision."score" <= ${maxScore}` : null;

const dateFromFilter = (dateFrom?: string) => {
  if (!dateFrom) return null;
  const parsed = new Date(dateFrom);
  if (Number.isNaN(parsed.getTime())) return null;
  return Prisma.sql`a."updatedAt" >= ${parsed}`;
};

const dateToFilter = (dateTo?: string) => {
  if (!dateTo) return null;
  const parsed = new Date(dateTo);
  if (Number.isNaN(parsed.getTime())) return null;
  return Prisma.sql`a."updatedAt" <= ${parsed}`;
};

const isArtifactType = (type?: string): type is "npm" | "python" | "docker" =>
  type === "npm" || type === "python" || type === "docker";

const isDecisionStatus = (status?: string): status is "approved" | "warn" | "review" | "blocked" =>
  status === "approved" || status === "warn" || status === "review" || status === "blocked";

const escapeLike = (value: string) => value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");

const isSql = (value: Prisma.Sql | null): value is Prisma.Sql => value !== null;

const paginationClause = (pagination?: { offset: number; limit: number }) => {
  if (!pagination) return Prisma.sql``;
  return Prisma.sql`LIMIT ${pagination.limit} OFFSET ${pagination.offset}`;
};
