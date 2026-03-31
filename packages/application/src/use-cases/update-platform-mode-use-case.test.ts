import { describe, expect, it, vi } from "vitest";
import { UpdatePlatformModeUseCase } from "./update-platform-mode-use-case.js";

describe("UpdatePlatformModeUseCase", () => {
  it("persists the mode change, returns the public DTO, and records audit information", async () => {
    const configs = {
      get: vi.fn(async () => ({
        mode: "observation",
        updatedAt: "2026-03-30T08:00:00.000Z",
        updatedBy: "seed@gatekeeper.local"
      })),
      saveMode: vi.fn(async (mode: "observation" | "warn" | "enforce", updatedBy: string) => ({
        mode,
        updatedAt: "2026-03-31T11:00:00.000Z",
        updatedBy
      }))
    };
    const auditLogs = {
      record: vi.fn(async () => undefined),
      listForTarget: vi.fn()
    };
    const useCase = new UpdatePlatformModeUseCase(
      configs,
      {
        getCurrentUser: vi.fn(async () => ({
          email: "admin@gatekeeper.local",
          role: "admin" as const
        }))
      },
      auditLogs,
      {
        features: {
          npm: true,
          python: true,
          docker: false
        }
      }
    );

    await expect(useCase.execute("warn")).resolves.toEqual({
      mode: "warn",
      features: {
        npm: true,
        python: true,
        docker: false
      },
      updatedAt: "2026-03-31T11:00:00.000Z",
      updatedBy: "admin@gatekeeper.local"
    });
    expect(configs.saveMode).toHaveBeenCalledWith("warn", "admin@gatekeeper.local");
    expect(auditLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorEmail: "admin@gatekeeper.local",
        action: "platform.mode.updated",
        payload: expect.objectContaining({
          previousMode: "observation",
          nextMode: "warn"
        })
      })
    );
  });
});
