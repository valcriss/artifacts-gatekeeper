import { describe, expect, it } from "vitest";
import { resolvePythonArtifact } from "./python-resolution.js";

describe("resolvePythonArtifact", () => {
  it("selects a compatible wheel before an sdist", () => {
    const result = resolvePythonArtifact(
      "requests",
      "2.32.3",
      [
        { name: "requests-2.32.3.tar.gz", kind: "sdist" },
        {
          name: "requests-2.32.3-py3-none-any.whl",
          kind: "wheel",
          platform: "any",
          requiresPython: ">=3.8"
        }
      ],
      { pythonVersion: "3.11", platform: "linux-x86_64" }
    );

    expect(result?.file?.kind).toBe("wheel");
  });

  it("returns null when source distributions are disabled and no wheel matches", () => {
    const result = resolvePythonArtifact(
      "legacy",
      "1.0.0",
      [{ name: "legacy-1.0.0.tar.gz", kind: "sdist" }],
      { allowSourceDistributions: false }
    );

    expect(result).toBeNull();
  });

  it("rejects incompatible runtime constraints", () => {
    const result = resolvePythonArtifact(
      "future-only",
      "1.0.0",
      [
        {
          name: "future-only-1.0.0-py3-none-any.whl",
          kind: "wheel",
          requiresPython: ">=3.12"
        }
      ],
      { pythonVersion: "3.11" }
    );

    expect(result).toBeNull();
  });

  it("accepts exact python version constraints", () => {
    const result = resolvePythonArtifact(
      "exact",
      "1.0.0",
      [{ name: "exact-1.0.0-py3-none-any.whl", kind: "wheel", requiresPython: "==3.11" }],
      { pythonVersion: "3.11" }
    );

    expect(result?.file?.kind).toBe("wheel");
  });

  it("matches explicit platform wheels before falling back", () => {
    const result = resolvePythonArtifact(
      "platform",
      "1.0.0",
      [{ name: "platform-1.0.0-manylinux.whl", kind: "wheel", platform: "linux-x86_64" }],
      { pythonVersion: "3.11", platform: "linux-x86_64" }
    );

    expect(result?.file?.name).toContain("manylinux");
  });

  it("supports upper-bound runtime constraints", () => {
    const result = resolvePythonArtifact(
      "bounded",
      "1.0.0",
      [{ name: "bounded-1.0.0-py3-none-any.whl", kind: "wheel", requiresPython: "<=3.11" }],
      { pythonVersion: "3.11" }
    );

    expect(result?.file?.kind).toBe("wheel");
  });

  it("supports strict greater-than runtime constraints", () => {
    const result = resolvePythonArtifact(
      "strict",
      "1.0.0",
      [{ name: "strict-1.0.0-py3-none-any.whl", kind: "wheel", requiresPython: ">3.10" }],
      { pythonVersion: "3.11" }
    );

    expect(result?.file?.kind).toBe("wheel");
  });

  it("rejects strict lower-than runtime constraints when incompatible", () => {
    const result = resolvePythonArtifact(
      "ceiling",
      "1.0.0",
      [{ name: "ceiling-1.0.0-py3-none-any.whl", kind: "wheel", requiresPython: "<3.11" }],
      { pythonVersion: "3.11" }
    );

    expect(result).toBeNull();
  });
});
