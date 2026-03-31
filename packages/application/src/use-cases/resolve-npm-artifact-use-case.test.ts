import { describe, expect, it, vi } from "vitest";
import { ResolveNpmArtifactUseCase } from "./resolve-npm-artifact-use-case.js";

describe("ResolveNpmArtifactUseCase", () => {
  it("delegates metadata lookup and resolves compatible versions", async () => {
    const npmRegistry = {
      getPackageMetadata: vi.fn(async () => ({
        name: "lodash",
        versions: ["4.17.20", "4.17.21"],
        latest: "4.17.21"
      })),
      downloadPackageVersion: vi.fn(async () => ({
        content: new Uint8Array(),
        sourceUrl: "https://nexus.local/lodash/-/lodash-4.17.21.tgz"
      }))
    };
    const useCase = new ResolveNpmArtifactUseCase(npmRegistry);
    const result = await useCase.execute({
      packageName: "lodash",
      requestedRange: "^4.17.0"
    });

    expect(result?.resolvedVersion).toBe("4.17.21");
    expect(npmRegistry.getPackageMetadata).toHaveBeenCalledWith("lodash");
  });
});
