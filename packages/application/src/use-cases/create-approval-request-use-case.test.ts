import { describe, expect, it, vi } from "vitest";
import { CreateApprovalRequestUseCase } from "./create-approval-request-use-case.js";

describe("CreateApprovalRequestUseCase", () => {
  it("creates a pending request", async () => {
    const create = vi.fn(async (value) => value);
    const useCase = new CreateApprovalRequestUseCase({ create, list: vi.fn(), review: vi.fn() });
    const result = await useCase.execute({
      id: "req-1",
      artifactId: "artifact-1",
      requestedBy: "guest@gatekeeper.local",
      reason: "Need this dependency"
    });

    expect(create).toHaveBeenCalledOnce();
    expect(result.status).toBe("pending");
  });
});

