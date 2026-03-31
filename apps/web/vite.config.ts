import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  define: {
    __APP_IS_DEV__: JSON.stringify(process.env.NODE_ENV !== "production"),
    __DEV_DEFAULT_LOGIN__: JSON.stringify(
      process.env.NODE_ENV !== "production" && process.env.VITE_DEV_DEFAULT_LOGIN === "true"
    )
  },
  resolve: {
    alias: {
      "@gatekeeper/application/public-contracts": fileURLToPath(
        new URL("../../packages/application/src/public-contracts.ts", import.meta.url)
      )
    }
  },
  server: {
    port: 5173
  }
});
