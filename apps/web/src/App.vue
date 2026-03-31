<template>
  <div class="min-h-screen bg-[radial-gradient(circle_at_top,_#1e293b,_#020617_55%)]">
    <header class="border-b border-white/10 bg-slate-950/70 backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div>
          <p class="text-xs uppercase tracking-[0.35em] text-cyan-300">Gatekeeper</p>
          <h1 class="font-serif text-2xl text-white">Software Supply Chain Governance</h1>
          <p class="mt-1 text-xs uppercase tracking-[0.2em] text-slate-400">
            Mode: {{ platform.mode }}
          </p>
        </div>
        <nav class="flex gap-4 text-sm text-slate-300">
          <RouterLink to="/">Dashboard</RouterLink>
          <RouterLink to="/artifacts">Artifacts</RouterLink>
          <RouterLink v-if="auth.isAdmin" to="/admin/artifacts">Admin Artifacts</RouterLink>
          <RouterLink to="/requests">Requests</RouterLink>
          <RouterLink v-if="auth.isAdmin" to="/scoring">Scoring</RouterLink>
        </nav>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-6 py-8">
      <LoginPanel />
      <RouterView />
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from "vue";
import LoginPanel from "./components/LoginPanel.vue";
import { useAuthStore } from "./stores/auth";
import { usePlatformStore } from "./stores/platform";

const auth = useAuthStore();
const platform = usePlatformStore();

onMounted(async () => {
  await Promise.all([auth.hydrateSession(), platform.hydrate()]);
});
</script>
