export interface AuditLogRepository {
  record(entry: {
    actorEmail: string;
    action: string;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
  }): Promise<void>;
  listForTarget(targetType: string, targetId: string): Promise<Array<{
    actorEmail: string;
    action: string;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
    createdAt: string;
  }>>;
}
