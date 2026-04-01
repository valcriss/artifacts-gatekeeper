import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import type { ApiDependencies } from "./types.js";

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

describe("npm proxy integration", () => {
  const tempDirs: string[] = [];
  const tarballs = new Map<string, Uint8Array>();
  let currentMode: "observation" | "warn" | "enforce" = "enforce";

  const deps: ApiDependencies = {
    artifacts: {
      findById: vi.fn(async () => null),
      findLatestStateById: vi.fn(async () => null),
      save: vi.fn(async (value) => ({
        id: `${value.identifier.name}-${value.identifier.version}`,
        catalogKey: value.catalogKey,
        identifier: value.identifier,
        metadata: value.metadata
      })),
      search: vi.fn(async () => []),
      searchPage: vi.fn(async () => ({ items: [], total: 0, page: 1, limit: 20 })),
      searchPageLatestState: vi.fn(async () => ({ items: [], total: 0, page: 1, limit: 20 })),
      searchPageWithLatestDecision: vi.fn(async () => ({ items: [], total: 0, page: 1, limit: 20 })),
      listLatestStatesByIds: vi.fn(async () => []),
      listLatestStates: vi.fn(async () => []),
      listWithLatestDecision: vi.fn(async () => []),
      findByCatalogKey: vi.fn(async () => null)
    },
    artifactFiles: {
      listByArtifactId: vi.fn(async () => []),
      replaceForArtifact: vi.fn(async (_artifactId, files) => files)
    },
    decisions: {
      findLatestByArtifactId: vi.fn(async () => null),
      listByArtifactId: vi.fn(async () => []),
      findLatestByArtifactIds: vi.fn(async () => ({})),
      save: vi.fn(async (value) => value)
    },
    requests: {
      create: vi.fn(async (value) => value),
      findById: vi.fn(async () => null),
      list: vi.fn(async () => []),
      listByRequestedBy: vi.fn(async () => []),
      review: vi.fn(async () => null),
      listByArtifactId: vi.fn(async () => [])
    },
    analyses: {
      create: vi.fn(async (value) => value),
      listByArtifactId: vi.fn(async () => [])
    },
    overrides: {
      create: vi.fn(async (value) => value),
      listByArtifactId: vi.fn(async () => [])
    },
    scoringConfigs: {
      getActive: vi.fn(async () => ({
        version: 1,
        createdBy: "admin@gatekeeper.local",
        createdAt: "2026-04-01T00:00:00.000Z",
        policy: {
          weights: {
            vulnerabilities: 25,
            supplyChain: 20,
            provenance: 15,
            freshness: 10,
            maintenance: 10,
            reputation: 10,
            hygiene: 10
          },
          thresholds: { warn: 40, review: 60, block: 80 }
        }
      })),
      listVersions: vi.fn(async () => []),
      save: vi.fn(async () => null)
    },
    auditLogs: { record: vi.fn(async () => undefined), listForTarget: vi.fn(async () => []) },
    metadataCache: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined)
    },
    decisionCache: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined)
    },
    resolutionCache: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined)
    },
    npmRegistry: {
      getPackageMetadata: vi.fn(async (packageName: string) => {
        if (packageName === "@demo/pkg") {
          return {
            name: "@demo/pkg",
            versions: ["1.0.0", "1.1.0"],
            latest: "1.1.0",
            distTags: { latest: "1.1.0", beta: "1.0.0" },
            quarantinedVersions: []
          };
        }
        return {
          name: "demo-pkg",
          versions: ["1.0.0", "1.0.5", "1.1.0"],
          latest: "1.1.0",
          distTags: { latest: "1.1.0", beta: "1.0.5" },
          quarantinedVersions: []
        };
      }),
      downloadPackageVersion: vi.fn(async (packageName: string, version: string) => ({
        content: tarballs.get(`${packageName}@${version}`) ?? new Uint8Array(),
        sourceUrl: `https://registry.local/${packageName}/-/${version}.tgz`
      }))
    },
    pythonRegistry: {
      getPackageMetadata: vi.fn(async () => ({ name: "requests", versions: [], files: [] }))
    },
    dockerRegistry: {
      resolveTag: vi.fn(async () => ({
        repository: "library/nginx",
        tag: "latest",
        digest: "sha256:docker"
      }))
    },
    scheduler: { enqueue: vi.fn(async () => undefined) },
    platformConfigs: {
      get: vi.fn(async () => ({ mode: currentMode, updatedAt: "2026-04-01T00:00:00.000Z", updatedBy: "admin@gatekeeper.local" })),
      saveMode: vi.fn(async (mode: "observation" | "warn" | "enforce", updatedBy: string) => ({
        mode,
        updatedAt: "2026-04-01T00:00:00.000Z",
        updatedBy
      }))
    },
    authService: { verifyCredentials: vi.fn(async () => null) },
    sessionTokens: { sign: vi.fn(async () => "token") },
    health: {
      database: vi.fn(async () => true),
      redis: vi.fn(async () => true),
      scheduler: vi.fn(async () => true),
      trivy: vi.fn(async () => "enabled" as const)
    },
    npmAnalyzer: {
      analyze: vi.fn(async (identifier: { version?: string }) => ({
        vulnerabilities: identifier.version === "1.1.0" ? 95 : 5,
        supplyChain: 5,
        provenance: 5,
        freshness: 5,
        maintenance: 5,
        reputation: 5,
        hygiene: 5,
        analysisSummary: {
          status: "completed" as const,
          scanner: "trivy" as const,
          source: "trivy" as const,
          resolvedVersion: identifier.version,
          vulnerabilities: {
            critical: identifier.version === "1.1.0" ? 1 : 0,
            high: 0,
            medium: 0,
            low: 0
          },
          quarantined: false
        },
        reasons: identifier.version === "1.1.0"
          ? [{ code: "critical-vulnerability", message: "demo-pkg is blocked by Gatekeeper", blocking: true }]
          : []
      }))
    },
    mode: "enforce",
    features: { npm: true, python: true, docker: true }
  };

  let app: Awaited<ReturnType<typeof buildApp>>;
  let registryUrl: string;

  beforeAll(async () => {
    currentMode = "enforce";
    tarballs.set("demo-pkg@1.0.0", await buildPackageTarball("demo-pkg", "1.0.0"));
    tarballs.set("demo-pkg@1.0.5", await buildPackageTarball("demo-pkg", "1.0.5"));
    tarballs.set("demo-pkg@1.1.0", await buildPackageTarball("demo-pkg", "1.1.0"));
    tarballs.set("@demo/pkg@1.0.0", await buildPackageTarball("@demo/pkg", "1.0.0"));
    tarballs.set("@demo/pkg@1.1.0", await buildPackageTarball("@demo/pkg", "1.1.0"));
    app = await buildApp(deps);
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    registryUrl = `${address}/npm/`;
  });

  afterAll(async () => {
    if (app) await app.close();
    await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  afterEach(() => {
    currentMode = "enforce";
  });

  it("installs an approved exact-version package through Gatekeeper as an npm registry", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@1.0.0", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "demo-pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "demo-pkg", version: "1.0.0" });
  });

  it("installs the best approved version when npm requests the package without a version", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "demo-pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "demo-pkg", version: "1.0.5" });
  });

  it("installs the filtered latest tag when npm explicitly requests latest", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@latest", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "demo-pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "demo-pkg", version: "1.0.5" });
  });

  it("installs an approved compatible version for semver ranges", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@^1.0.0", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "demo-pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed.name).toBe("demo-pkg");
    expect(["1.0.0", "1.0.5"]).toContain(installed.version);
  });

  it("installs scoped packages through the Gatekeeper npm proxy", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "@demo/pkg@1.0.0", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "@demo", "pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "@demo/pkg", version: "1.0.0" });
  });

  it("installs the best approved scoped version when npm requests the package without a version", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "@demo/pkg", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "@demo", "pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "@demo/pkg", version: "1.0.0" });
  });

  it("installs an approved compatible scoped version for semver ranges", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "@demo/pkg@^1.0.0", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "@demo", "pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "@demo/pkg", version: "1.0.0" });
  });

  it("keeps risky pinned installs available in warn mode", async () => {
    currentMode = "warn";
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@1.1.0", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "demo-pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "demo-pkg", version: "1.1.0" });
  });

  it("keeps risky pinned installs available in observation mode", async () => {
    currentMode = "observation";
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@1.1.0", registryUrl);

    expect(result.code).toBe(0);
    const installed = JSON.parse(
      await readFile(join(projectDir, "node_modules", "demo-pkg", "package.json"), "utf8")
    ) as { name: string; version: string };
    expect(installed).toMatchObject({ name: "demo-pkg", version: "1.1.0" });
  });

  it("fails clearly when Gatekeeper blocks a package tarball", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@1.1.0", registryUrl);

    expect(result.code).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toContain("ETARGET");
    expect(`${result.stdout}\n${result.stderr}`).toContain("demo-pkg@1.1.0");
  });

  it("fails clearly when npm requests a version that does not exist", async () => {
    const projectDir = await createTempProject();
    const result = await runNpmInstall(projectDir, "demo-pkg@1.2.3", registryUrl);

    expect(result.code).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toContain("ETARGET");
    expect(`${result.stdout}\n${result.stderr}`).toContain("demo-pkg@1.2.3");
  });

  async function createTempProject() {
    const projectDir = await mkdtemp(join(tmpdir(), "gatekeeper-npm-project-"));
    const cacheDir = join(projectDir, ".npm-cache");
    tempDirs.push(projectDir);
    await mkdir(cacheDir, { recursive: true });
    await writeFile(
      join(projectDir, "package.json"),
      JSON.stringify({ name: "gatekeeper-fixture", version: "1.0.0", private: true }, null, 2)
    );
    await writeFile(
      join(projectDir, ".npmrc"),
      [
        `registry=${registryUrl}`,
        `cache=${cacheDir}`,
        "audit=false",
        "fund=false",
        "fetch-retries=0",
        "loglevel=warn"
      ].join("\n")
    );
    return projectDir;
  }
});

const buildPackageTarball = async (name: string, version: string) => {
  const fixtureDir = await mkdtemp(join(tmpdir(), "gatekeeper-npm-pack-"));
  const packageDir = join(fixtureDir, "package");
  await mkdir(packageDir, { recursive: true });
  await writeFile(
    join(packageDir, "package.json"),
    JSON.stringify({ name, version, main: "index.js" }, null, 2)
  );
  await writeFile(
    join(packageDir, "index.js"),
    `module.exports = function ${name.replace(/[^a-zA-Z0-9]/g, "_")}() { return "${version}"; };\n`
  );

  const packed = await runProcess(npmCommand, ["pack", packageDir], fixtureDir);
  const tarballName = packed.stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
  if (!tarballName) throw new Error(`Unable to determine tarball name for ${name}@${version}`);
  const tarball = new Uint8Array(await readFile(join(fixtureDir, tarballName)));
  await rm(fixtureDir, { recursive: true, force: true });
  return tarball;
};

const runNpmInstall = (cwd: string, dependency: string, registryUrl: string) =>
  runProcess(
    npmCommand,
    ["install", dependency, "--registry", registryUrl, "--no-audit", "--no-fund", "--loglevel", "warn"],
    cwd
  );

const runProcess = (command: string, args: string[], cwd: string) =>
  new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: process.platform === "win32"
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        code: code ?? 1,
        stdout,
        stderr
      });
    });
  });
