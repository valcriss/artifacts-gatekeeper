import type { TrivyHealthStatus } from "../dto/health-status.js";

export interface HealthCheckPort {
  database(): Promise<boolean>;
  redis(): Promise<boolean>;
  scheduler(): Promise<boolean>;
  trivy(): Promise<TrivyHealthStatus>;
}
