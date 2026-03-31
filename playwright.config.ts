import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:4173"
  },
  webServer: {
    command: "npx pnpm --filter @gatekeeper/web dev --host 127.0.0.1 --port 4173",
    env: {
      VITE_DEV_DEFAULT_LOGIN: "true",
      VITE_API_BASE_URL: ""
    },
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
    timeout: 120000
  }
});
