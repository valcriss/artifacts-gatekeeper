import type { HealthStatusDto } from "../dto/health-status.js";
import type { HealthCheckPort } from "../ports/health-check-port.js";

export class GetHealthStatusUseCase {
  constructor(private readonly health: HealthCheckPort) {}

  async execute(): Promise<HealthStatusDto> {
    const [database, redis, scheduler, trivy] = await Promise.all([
      this.health.database(),
      this.health.redis(),
      this.health.scheduler(),
      this.health.trivy()
    ]);
    return {
      status: database && redis ? "ok" : "degraded",
      checks: { database, redis, scheduler, trivy }
    };
  }
}
