import { describe, expect, it, vi } from "vitest";
import { GetHealthStatusUseCase } from "./get-health-status-use-case.js";

describe("GetHealthStatusUseCase", () => {
  it("returns ok when core dependencies are healthy", async () => {
    const useCase = new GetHealthStatusUseCase({
      database: vi.fn(async () => true),
      redis: vi.fn(async () => true),
      scheduler: vi.fn(async () => true),
      trivy: vi.fn(async () => "enabled" as const)
    });

    await expect(useCase.execute()).resolves.toEqual({
      status: "ok",
      checks: {
        database: true,
        redis: true,
        scheduler: true,
        trivy: "enabled"
      }
    });
  });

  it("returns degraded when a core dependency is unavailable", async () => {
    const useCase = new GetHealthStatusUseCase({
      database: vi.fn(async () => false),
      redis: vi.fn(async () => true),
      scheduler: vi.fn(async () => true),
      trivy: vi.fn(async () => "unavailable" as const)
    });

    await expect(useCase.execute()).resolves.toEqual({
      status: "degraded",
      checks: {
        database: false,
        redis: true,
        scheduler: true,
        trivy: "unavailable"
      }
    });
  });
});
