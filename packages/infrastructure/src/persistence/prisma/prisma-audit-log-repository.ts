import type { AuditLogRepository } from "@gatekeeper/application";
import type { Prisma, PrismaClient } from "@prisma/client";

const toDomain = (entry: {
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  payload: unknown;
  createdAt: Date;
}) => ({
  actorEmail: entry.actorEmail,
  action: entry.action,
  targetType: entry.targetType,
  targetId: entry.targetId,
  payload: entry.payload as Record<string, unknown>,
  createdAt: entry.createdAt.toISOString()
});

export class PrismaAuditLogRepository implements AuditLogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async record(entry: {
    actorEmail: string;
    action: string;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
  }) {
    await this.prisma.auditLog.create({
      data: { ...entry, payload: entry.payload as Prisma.InputJsonValue }
    });
  }

  async listForTarget(targetType: string, targetId: string) {
    const entries = await this.prisma.auditLog.findMany({
      where: { targetType, targetId },
      orderBy: { createdAt: "desc" }
    });
    return entries.map(toDomain);
  }
}
