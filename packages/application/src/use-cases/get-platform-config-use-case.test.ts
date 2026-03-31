import { describe, expect, it, vi } from "vitest";
import { GetPlatformConfigUseCase } from "./get-platform-config-use-case.js";

describe("GetPlatformConfigUseCase", () => {
  it("returns persisted mode and metadata when configuration exists", async () => {
    const useCase = new GetPlatformConfigUseCase(
      {
        get: vi.fn(async () => ({
          mode: "warn",
          updatedAt: "2026-03-31T10:00:00.000Z",
          updatedBy: "admin@gatekeeper.local"
        })),
        saveMode: vi.fn()
      },
      {
        mode: "observation",
        features: {
          npm: true,
          python: true,
          docker: false
        }
      }
    );

    await expect(useCase.execute()).resolves.toEqual({
      mode: "warn",
      features: {
        npm: true,
        python: true,
        docker: false
      },
      updatedAt: "2026-03-31T10:00:00.000Z",
      updatedBy: "admin@gatekeeper.local"
    });
  });

  it("falls back to environment defaults when no persisted config exists", async () => {
    const useCase = new GetPlatformConfigUseCase(
      {
        get: vi.fn(async () => null),
        saveMode: vi.fn()
      },
      {
        mode: "enforce",
        features: {
          npm: true,
          python: false,
          docker: true
        }
      }
    );

    await expect(useCase.execute()).resolves.toEqual({
      mode: "enforce",
      features: {
        npm: true,
        python: false,
        docker: true
      },
      updatedAt: null,
      updatedBy: null
    });
  });
});
