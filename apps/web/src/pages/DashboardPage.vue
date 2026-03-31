<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import SurfaceCard from "../components/SurfaceCard.vue";
import { api, emptyDashboardMetrics, emptyHealthStatus } from "../services/api";
import { isEcosystemEnabled, toEcosystem } from "../services/platform";
import type { DashboardMetrics, HealthStatus } from "../services/api";
import { useAuthStore } from "../stores/auth";
import { usePlatformStore } from "../stores/platform";

const metrics = ref<DashboardMetrics>(emptyDashboardMetrics());
const health = ref<HealthStatus>(emptyHealthStatus());
const auth = useAuthStore();
const platform = usePlatformStore();
const loading = ref(false);
const error = ref("");
const modeDraft = ref<"observation" | "warn" | "enforce">("observation");
const modeStatus = ref("");
const modeSaving = ref(false);

const metricCards = computed(() => [
  ["Total Artifacts", metrics.value.totalArtifacts],
  ["Approved", metrics.value.approved],
  ["Warned", metrics.value.warned],
  ["Blocked", metrics.value.blocked],
  ["Would Block In Enforce", metrics.value.wouldBlockInEnforce]
]);

const ecosystemCards = computed(() =>
  metrics.value.ecosystems.map((entry: DashboardMetrics["ecosystems"][number]) => ({
    ...entry,
    label: entry.type.toUpperCase(),
    enabled: (() => {
      const ecosystem = toEcosystem(entry.type);
      return ecosystem ? isEcosystemEnabled(platform.features, ecosystem) : false;
    })()
  }))
);

const adminArtifactsLink = (query: Record<string, string> = {}) => ({
  path: "/admin/artifacts",
  query
});

const adminArtifactsPresetLink = (preset: "attention" | "would-block") =>
  adminArtifactsLink({ preset });

const adminArtifactsScanLink = (scan: "pending" | "unavailable") =>
  adminArtifactsLink({ preset: "attention", scan });

const adminArtifactsEcosystemLink = (type: string) =>
  adminArtifactsLink({ type });

const artifactDetailsLink = (id: string) => `/artifacts/${id}`;

const saveMode = async () => {
  if (!auth.isAdmin || modeSaving.value) return;
  modeSaving.value = true;
  modeStatus.value = "";
  try {
    await platform.updateMode(modeDraft.value);
    modeStatus.value = `Platform mode updated to ${platform.mode}.`;
  } catch (nextError) {
    modeStatus.value = nextError instanceof Error ? nextError.message : "Unable to update platform mode";
  } finally {
    modeSaving.value = false;
  }
};

onMounted(async () => {
  loading.value = true;
  error.value = "";
  try {
    if (!platform.loaded) {
      await platform.hydrate();
    }
    modeDraft.value = platform.mode;
    metrics.value = await api.getDashboard();
    if (auth.isAdmin) {
      health.value = await api.getHealth();
    }
  } catch (nextError) {
    error.value = nextError instanceof Error ? nextError.message : "Unable to load dashboard";
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="space-y-6">
    <SurfaceCard v-if="loading">
      <p class="text-sm text-slate-400">Loading dashboard…</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="error">
      <p class="text-sm text-rose-300">{{ error }}</p>
    </SurfaceCard>
    <div class="grid gap-6 md:grid-cols-5">
      <SurfaceCard v-for="[key, value] in metricCards" :key="key">
        <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">{{ key }}</p>
        <p class="mt-4 text-4xl font-semibold text-white">{{ value }}</p>
        <RouterLink
          v-if="auth.isAdmin && key === 'Would Block In Enforce'"
          :to="adminArtifactsPresetLink('would-block')"
          class="mt-3 inline-flex text-xs text-cyan-300 underline-offset-4 hover:underline"
        >
          Review artifacts
        </RouterLink>
      </SurfaceCard>
    </div>
    <div class="grid gap-6 md:grid-cols-2">
      <SurfaceCard v-if="auth.isAdmin">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 class="text-xl text-white">Platform Mode</h2>
            <p class="mt-1 text-sm text-slate-400">
              Switch progressively between observation, warn, and enforce.
            </p>
            <p class="mt-2 text-xs text-slate-500">
              Updated by {{ platform.config.updatedBy ?? "environment default" }}
              on {{ platform.config.updatedAt ?? "startup fallback" }}
            </p>
          </div>
          <p class="rounded-full bg-cyan-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">
            {{ platform.mode }}
          </p>
        </div>
        <div class="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
          <select v-model="modeDraft" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
            <option value="observation">observation</option>
            <option value="warn">warn</option>
            <option value="enforce">enforce</option>
          </select>
          <button
            class="rounded-xl border border-cyan-300/40 px-4 py-2 text-sm text-cyan-200 disabled:opacity-50"
            :disabled="modeSaving || modeDraft === platform.mode"
            @click="saveMode"
          >
            {{ modeSaving ? "Saving..." : "Update mode" }}
          </button>
        </div>
        <p v-if="modeStatus" class="mt-3 text-sm" :class="modeStatus.includes('Unable') ? 'text-rose-300' : 'text-cyan-300'">
          {{ modeStatus }}
        </p>
      </SurfaceCard>
      <SurfaceCard>
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-xl text-white">Ecosystem Overview</h2>
          <RouterLink
            v-if="auth.isAdmin"
            :to="adminArtifactsLink()"
            class="text-xs text-cyan-300 underline-offset-4 hover:underline"
          >
            Open admin explorer
          </RouterLink>
        </div>
        <div class="mt-4 grid gap-3 md:grid-cols-3">
          <div v-for="entry in ecosystemCards" :key="entry.type" class="rounded-2xl bg-slate-950/80 p-4">
            <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">{{ entry.label }}</p>
            <p class="mt-3 text-2xl text-white">{{ entry.total }}</p>
            <p class="mt-2 text-xs" :class="entry.enabled ? 'text-emerald-300' : 'text-amber-300'">
              {{ entry.enabled ? "enabled" : "disabled by feature flag" }}
            </p>
            <p class="mt-2 text-xs text-slate-400">
              risky={{ entry.risky }} | blocked={{ entry.blocked }} | scans pending={{ entry.pendingScans }}
            </p>
            <RouterLink
              v-if="auth.isAdmin && entry.enabled"
              :to="adminArtifactsEcosystemLink(entry.type)"
              class="mt-3 inline-flex text-xs text-cyan-300 underline-offset-4 hover:underline"
            >
              Filter {{ entry.label }}
            </RouterLink>
          </div>
        </div>
      </SurfaceCard>
      <SurfaceCard>
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-xl text-white">Scan And Request State</h2>
          <RouterLink
            v-if="auth.isAdmin"
            :to="adminArtifactsPresetLink('attention')"
            class="text-xs text-cyan-300 underline-offset-4 hover:underline"
          >
            Focus pending scans
          </RouterLink>
        </div>
        <div class="mt-4 grid gap-3 md:grid-cols-2">
          <div class="rounded-2xl bg-slate-950/80 p-4">
            <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Scans</p>
            <p class="mt-3 text-sm text-slate-300">pending {{ metrics.scanStatuses.pending }}</p>
            <p class="mt-1 text-sm text-slate-300">completed {{ metrics.scanStatuses.completed }}</p>
            <p class="mt-1 text-sm text-slate-300">unavailable {{ metrics.scanStatuses.unavailable }}</p>
            <div v-if="auth.isAdmin" class="mt-3 flex flex-wrap gap-3 text-xs">
              <RouterLink :to="adminArtifactsScanLink('pending')" class="text-cyan-300 underline-offset-4 hover:underline">
                Pending
              </RouterLink>
              <RouterLink
                :to="adminArtifactsScanLink('unavailable')"
                class="text-cyan-300 underline-offset-4 hover:underline"
              >
                Unavailable
              </RouterLink>
            </div>
          </div>
          <div class="rounded-2xl bg-slate-950/80 p-4">
            <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Requests</p>
            <p class="mt-3 text-sm text-slate-300">pending {{ metrics.requests.pending }}</p>
            <p class="mt-1 text-sm text-slate-300">approved {{ metrics.requests.approved }}</p>
            <p class="mt-1 text-sm text-slate-300">rejected {{ metrics.requests.rejected }}</p>
          </div>
        </div>
      </SurfaceCard>
    </div>
    <div class="grid gap-6 md:grid-cols-2">
      <SurfaceCard>
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-xl text-white">Recent Risky Artifacts</h2>
          <RouterLink
            v-if="auth.isAdmin"
            :to="adminArtifactsLink({ status: 'warn' })"
            class="text-xs text-cyan-300 underline-offset-4 hover:underline"
          >
            Open warned/reviewed
          </RouterLink>
        </div>
        <div class="mt-4 space-y-3">
          <div v-for="artifact in metrics.recentRiskyArtifacts" :key="artifact.id">
            <RouterLink :to="artifactDetailsLink(artifact.id)" class="text-white underline-offset-4 hover:underline">
              {{ artifact.name }}
            </RouterLink>
            <p class="text-sm text-slate-400">
              {{ artifact.type }} | {{ artifact.effectiveStatus }} | {{ artifact.scanStatus }}
            </p>
            <p class="text-xs text-slate-500">
              requested={{ artifact.requestedVersionOrTag }} | resolved={{ artifact.resolvedVersionOrDigest ?? "pending" }}
              | enforce={{ artifact.wouldBlockInEnforce ? "blocked" : "allowed" }}
            </p>
          </div>
        </div>
      </SurfaceCard>
      <SurfaceCard>
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-xl text-white">Scans Needing Attention</h2>
          <RouterLink
            v-if="auth.isAdmin"
            :to="adminArtifactsPresetLink('attention')"
            class="text-xs text-cyan-300 underline-offset-4 hover:underline"
          >
            Open attention queue
          </RouterLink>
        </div>
        <div class="mt-4 space-y-3">
          <div v-if="metrics.attentionRequiredArtifacts.length === 0" class="text-sm text-slate-400">
            No pending or unavailable scans.
          </div>
          <div v-for="artifact in metrics.attentionRequiredArtifacts" :key="`${artifact.id}-scan`">
            <RouterLink :to="artifactDetailsLink(artifact.id)" class="text-white underline-offset-4 hover:underline">
              {{ artifact.name }}
            </RouterLink>
            <p class="text-sm text-slate-400">
              {{ artifact.type }} | {{ artifact.scanStatus }} | {{ artifact.effectiveStatus }}
            </p>
            <p class="text-xs text-slate-500">
              requested={{ artifact.requestedVersionOrTag }} | resolved={{ artifact.resolvedVersionOrDigest ?? "pending" }}
            </p>
          </div>
        </div>
      </SurfaceCard>
    </div>
    <div class="grid gap-6 md:grid-cols-2">
      <SurfaceCard>
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-xl text-white">Would Block In Enforce</h2>
          <RouterLink
            v-if="auth.isAdmin"
            :to="adminArtifactsPresetLink('would-block')"
            class="text-xs text-cyan-300 underline-offset-4 hover:underline"
          >
            Open block queue
          </RouterLink>
        </div>
        <div class="mt-4 space-y-3">
          <div v-if="metrics.wouldBlockArtifacts.length === 0" class="text-sm text-slate-400">
            No artifacts currently blocked by hard rules or thresholds.
          </div>
          <div v-for="artifact in metrics.wouldBlockArtifacts" :key="`${artifact.id}-block`">
            <RouterLink :to="artifactDetailsLink(artifact.id)" class="text-white underline-offset-4 hover:underline">
              {{ artifact.name }}
            </RouterLink>
            <p class="text-sm text-slate-400">
              {{ artifact.type }} | {{ artifact.effectiveStatus }} | {{ artifact.scanStatus }}
            </p>
            <p class="text-xs text-slate-500">
              requested={{ artifact.requestedVersionOrTag }} | resolved={{ artifact.resolvedVersionOrDigest ?? "pending" }}
            </p>
          </div>
        </div>
      </SurfaceCard>
      <SurfaceCard>
        <h2 class="text-xl text-white">Request Activity</h2>
        <div class="mt-4 space-y-3">
          <div v-for="request in metrics.recentRequests" :key="request.id">
            <RouterLink
              :to="`/artifacts/${request.artifactId}`"
              class="text-white underline-offset-4 hover:underline"
            >
              {{ request.artifact?.displayName ?? request.artifactId }}
            </RouterLink>
            <p class="text-sm text-slate-400">
              {{ request.artifact?.type ?? "unknown" }} | {{ request.status }} | {{ request.requestedBy }}
            </p>
            <p
              v-if="request.artifact?.resolvedVersionOrDigest ?? request.artifact?.requestedVersionOrTag"
              class="text-xs text-slate-500"
            >
              reference={{ request.artifact?.resolvedVersionOrDigest ?? request.artifact?.requestedVersionOrTag }}
            </p>
            <p v-if="request.reviewedBy" class="text-xs text-slate-500">reviewed by {{ request.reviewedBy }}</p>
          </div>
        </div>
      </SurfaceCard>
    </div>
    <SurfaceCard v-if="auth.isAdmin">
      <div class="flex items-center justify-between gap-4">
        <div>
          <h2 class="text-xl text-white">Operability</h2>
          <p class="mt-1 text-sm text-slate-400">Runtime health for admin visibility</p>
        </div>
        <p
          class="rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]"
          :class="health.status === 'ok' ? 'bg-emerald-400/15 text-emerald-200' : 'bg-amber-400/15 text-amber-200'"
        >
          {{ health.status }}
        </p>
      </div>
      <div class="mt-4 grid gap-3 md:grid-cols-4">
        <div class="rounded-2xl bg-slate-950/80 p-4">
          <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Database</p>
          <p class="mt-3 text-lg text-white">{{ health.checks.database ? "reachable" : "down" }}</p>
        </div>
        <div class="rounded-2xl bg-slate-950/80 p-4">
          <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Redis</p>
          <p class="mt-3 text-lg text-white">{{ health.checks.redis ? "reachable" : "down" }}</p>
        </div>
        <div class="rounded-2xl bg-slate-950/80 p-4">
          <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Scheduler</p>
          <p class="mt-3 text-lg text-white">{{ health.checks.scheduler ? "ready" : "degraded" }}</p>
        </div>
        <div class="rounded-2xl bg-slate-950/80 p-4">
          <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Trivy</p>
          <p class="mt-3 text-lg text-white">{{ health.checks.trivy }}</p>
        </div>
      </div>
    </SurfaceCard>
  </div>
</template>
