export type HealthOverallStatus = "ok" | "degraded";
export type TrivyHealthStatus = "enabled" | "disabled" | "unavailable";

export interface HealthChecksDto {
  database: boolean;
  redis: boolean;
  scheduler: boolean;
  trivy: TrivyHealthStatus;
}

export interface HealthStatusDto {
  status: HealthOverallStatus;
  checks: HealthChecksDto;
}
