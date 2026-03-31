import { defineStore } from "pinia";
import { api, emptyPlatformConfig } from "../services/api";

export const usePlatformStore = defineStore("platform", {
  state: () => ({
    config: emptyPlatformConfig(),
    loaded: false
  }),
  getters: {
    features: (state) => state.config.features,
    mode: (state) => state.config.mode
  },
  actions: {
    async hydrate() {
      try {
        this.config = await api.getPlatform();
      } catch {
        this.config = emptyPlatformConfig();
      } finally {
        this.loaded = true;
      }
    },
    async updateMode(mode: "observation" | "warn" | "enforce") {
      this.config = await api.updatePlatformMode(mode);
      this.loaded = true;
    }
  }
});
