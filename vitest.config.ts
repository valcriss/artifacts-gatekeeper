import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts", "apps/api/**/*.test.ts"],
    coverage: {
      provider: "v8",
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90
      },
      include: [
        "packages/domain/src/**/*.ts",
        "packages/application/src/**/*.ts",
        "apps/api/src/**/*.ts"
      ],
      exclude: [
        "apps/api/src/server.ts",
        "apps/api/src/main.ts",
        "apps/api/src/plugins/*.ts",
        "apps/api/src/types.ts",
        "packages/application/src/dto/**/*.ts",
        "packages/application/src/ports/**/*.ts",
        "packages/application/src/index.ts",
        "packages/domain/src/artifact/types.ts",
        "packages/domain/src/index.ts"
      ]
    }
  }
});
