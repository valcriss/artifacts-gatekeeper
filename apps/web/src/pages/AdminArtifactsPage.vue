<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import SurfaceCard from "../components/SurfaceCard.vue";
import { api, emptyDashboardMetrics, type ArtifactListItem, type DashboardMetrics } from "../services/api";
import { enabledEcosystems, sanitizeEcosystemFilter } from "../services/platform";
import { useAuthStore } from "../stores/auth";
import { usePlatformStore } from "../stores/platform";

type AdminPreset = "all" | "attention" | "would-block";
type ScanFilter = "all" | "pending" | "completed" | "unavailable";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const artifacts = ref<ArtifactListItem[]>([]);
const page = ref(1);
const total = ref(0);
const limit = ref(12);
const loading = ref(false);
const error = ref("");
const search = ref("");
const type = ref("");
const status = ref("");
const minScore = ref("");
const maxScore = ref("");
const version = ref("");
const dateFrom = ref("");
const dateTo = ref("");
const preset = ref<AdminPreset>("all");
const scanFilter = ref<ScanFilter>("all");
const dashboard = ref<DashboardMetrics>(emptyDashboardMetrics());
const platform = usePlatformStore();

const presetButtons = computed<
  Array<{ value: AdminPreset; label: string; description: string; count: number }>
>(() => [
  {
    value: "all",
    label: "All latest states",
    description: "Browse every persisted latest state",
    count: dashboard.value.totalArtifacts
  },
  {
    value: "attention",
    label: "Scans needing attention",
    description: "Focus on pending or unavailable analysis",
    count: dashboard.value.attentionRequiredArtifacts.length
  },
  {
    value: "would-block",
    label: "Would block in enforce",
    description: "Focus on artifacts whose raw decision blocks",
    count: dashboard.value.wouldBlockArtifacts.length
  }
]);

const filteredArtifacts = computed(() => {
  if (scanFilter.value === "all") return artifacts.value;
  return artifacts.value.filter((artifact) => artifact.analysisSummary.scanStatus === scanFilter.value);
});

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / limit.value)));
const enabledTypes = computed(() => enabledEcosystems(platform.features));

const syncQuery = () => {
  const query: Record<string, string> = {};
  if (preset.value !== "all") query.preset = preset.value;
  if (search.value) query.term = search.value;
  if (type.value) query.type = type.value;
  if (status.value) query.status = status.value;
  if (version.value) query.version = version.value;
  if (minScore.value) query.minScore = minScore.value;
  if (maxScore.value) query.maxScore = maxScore.value;
  if (dateFrom.value) query.dateFrom = dateFrom.value;
  if (dateTo.value) query.dateTo = dateTo.value;
  if (scanFilter.value !== "all") query.scan = scanFilter.value;
  if (page.value > 1) query.page = String(page.value);
  void router.replace({ path: "/admin/artifacts", query });
};

const applyPreset = () => {
  if (preset.value === "would-block") {
    status.value = "blocked";
    scanFilter.value = "all";
    return;
  }
  if (preset.value === "attention") {
    status.value = "";
    scanFilter.value = "pending";
    return;
  }
};

const loadArtifacts = async () => {
  if (!auth.isAdmin) {
    error.value = "Admin access required.";
    artifacts.value = [];
    total.value = 0;
    return;
  }

  loading.value = true;
  error.value = "";
  const params = new URLSearchParams();
  if (search.value) params.set("term", search.value);
  if (type.value) params.set("type", type.value);
  if (status.value) params.set("status", status.value);
  if (version.value) params.set("version", version.value);
  if (minScore.value) params.set("minScore", minScore.value);
  if (maxScore.value) params.set("maxScore", maxScore.value);
  if (dateFrom.value) params.set("dateFrom", dateFrom.value);
  if (dateTo.value) params.set("dateTo", dateTo.value);
  params.set("page", String(page.value));
  params.set("limit", String(limit.value));

  try {
    const response = await api.getArtifacts(params);
    artifacts.value = response.items;
    total.value = response.total;
    limit.value = response.limit;
  } catch (nextError) {
    artifacts.value = [];
    total.value = 0;
    error.value = nextError instanceof Error ? nextError.message : "Unable to load admin artifacts";
  } finally {
    loading.value = false;
  }
};

const loadDashboard = async () => {
  if (!auth.isAdmin) {
    dashboard.value = emptyDashboardMetrics();
    return;
  }

  try {
    dashboard.value = await api.getDashboard();
  } catch {
    dashboard.value = emptyDashboardMetrics();
  }
};

const hydrateFromQuery = () => {
  const queryPreset = route.query.preset;
  preset.value =
    queryPreset === "attention" || queryPreset === "would-block" || queryPreset === "all"
      ? queryPreset
      : "all";
  search.value = typeof route.query.term === "string" ? route.query.term : "";
  type.value = sanitizeEcosystemFilter(
    platform.features,
    typeof route.query.type === "string" ? route.query.type : ""
  );
  status.value = typeof route.query.status === "string" ? route.query.status : "";
  version.value = typeof route.query.version === "string" ? route.query.version : "";
  minScore.value = typeof route.query.minScore === "string" ? route.query.minScore : "";
  maxScore.value = typeof route.query.maxScore === "string" ? route.query.maxScore : "";
  dateFrom.value = typeof route.query.dateFrom === "string" ? route.query.dateFrom : "";
  dateTo.value = typeof route.query.dateTo === "string" ? route.query.dateTo : "";
  scanFilter.value =
    route.query.scan === "pending" || route.query.scan === "completed" || route.query.scan === "unavailable"
      ? route.query.scan
      : "all";
  page.value = typeof route.query.page === "string" ? Number(route.query.page) || 1 : 1;
};

const previousPage = async () => {
  page.value = Math.max(1, page.value - 1);
  syncQuery();
  await loadArtifacts();
};

const nextPage = async () => {
  if (page.value >= pageCount.value) return;
  page.value += 1;
  syncQuery();
  await loadArtifacts();
};

const whyBlockedCodes = (artifact: ArtifactListItem) =>
  (artifact.analysisSummary.whyBlocked ?? []).map((reason) => reason.code).join(", ") || "n/a";

const selectPreset = async (nextPreset: AdminPreset) => {
  if (preset.value === nextPreset) return;
  preset.value = nextPreset;
};

onMounted(async () => {
  if (!platform.loaded) {
    await platform.hydrate();
  }
  hydrateFromQuery();
  applyPreset();
  await Promise.all([loadArtifacts(), loadDashboard()]);
});

watch(
  () => route.query,
  async () => {
    hydrateFromQuery();
    applyPreset();
    await loadArtifacts();
  }
);

watch([preset, search, type, status, minScore, maxScore, version, dateFrom, dateTo, scanFilter], async () => {
  page.value = 1;
  type.value = sanitizeEcosystemFilter(platform.features, type.value);
  if (preset.value !== "all") applyPreset();
  syncQuery();
  await loadArtifacts();
});
</script>

<template>
  <div class="space-y-4">
    <SurfaceCard>
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="text-xs uppercase tracking-[0.3em] text-cyan-300">Admin View</p>
          <h2 class="mt-2 text-2xl text-white">Artifact Latest State Explorer</h2>
          <p class="mt-2 text-sm text-slate-400">
            Focus on pending scans, unavailable analysis, and artifacts that would block in enforce mode.
          </p>
        </div>
      </div>
    </SurfaceCard>
    <SurfaceCard>
      <div class="grid gap-3 md:grid-cols-3">
        <button
          v-for="entry in presetButtons"
          :key="entry.value"
          type="button"
          class="rounded-2xl border px-4 py-4 text-left transition"
          :class="
            preset === entry.value
              ? 'border-cyan-300 bg-cyan-300/10 text-white'
              : 'border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-600'
          "
          @click="selectPreset(entry.value)"
        >
          <div class="flex items-center justify-between gap-3">
            <p class="text-sm font-semibold">{{ entry.label }}</p>
            <span
              class="rounded-full px-2.5 py-1 text-xs font-semibold"
              :class="
                preset === entry.value
                  ? 'bg-cyan-300/20 text-cyan-100'
                  : 'bg-slate-900 text-slate-300'
              "
            >
              {{ entry.count }}
            </span>
          </div>
          <p class="mt-2 text-xs text-slate-400">
            {{ entry.description }}
          </p>
        </button>
      </div>
    </SurfaceCard>
    <SurfaceCard>
      <div class="grid gap-3 md:grid-cols-10">
        <select v-model="preset" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
          <option value="all">All latest states</option>
          <option value="attention">Scans needing attention</option>
          <option value="would-block">Would block in enforce</option>
        </select>
        <input
          v-model="search"
          placeholder="Search by name"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
        <select v-model="type" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
          <option value="">All ecosystems</option>
          <option v-for="entry in enabledTypes" :key="entry" :value="entry">{{ entry }}</option>
        </select>
        <select v-model="status" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
          <option value="">All statuses</option>
          <option value="approved">approved</option>
          <option value="warn">warn</option>
          <option value="review">review</option>
          <option value="blocked">blocked</option>
        </select>
        <select v-model="scanFilter" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
          <option value="all">All scan states</option>
          <option value="pending">pending</option>
          <option value="completed">completed</option>
          <option value="unavailable">unavailable</option>
        </select>
        <input
          v-model="minScore"
          placeholder="Minimum score"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
        <input
          v-model="maxScore"
          placeholder="Maximum score"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
        <input
          v-model="version"
          placeholder="Version / tag / digest"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
        <input
          v-model="dateFrom"
          type="date"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
        <input
          v-model="dateTo"
          type="date"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
      </div>
    </SurfaceCard>
    <SurfaceCard v-if="loading">
      <p class="text-sm text-slate-400">Loading admin artifact states…</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="error">
      <p class="text-sm text-rose-300">{{ error }}</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="filteredArtifacts.length === 0">
      <p class="text-sm text-slate-400">No artifacts matched the current admin filters.</p>
    </SurfaceCard>
    <SurfaceCard v-for="artifact in filteredArtifacts" :key="artifact.id">
      <RouterLink :to="`/artifacts/${artifact.id}`" class="text-xl text-white">
        {{ artifact.displayName }}
      </RouterLink>
      <p class="mt-2 text-sm text-slate-300">{{ artifact.catalogKey }}</p>
      <p class="mt-2 text-xs uppercase tracking-[0.2em] text-slate-500">
        {{ artifact.identifier.type ?? artifact.metadataSummary.ecosystem }}
      </p>
      <p class="mt-2 text-sm text-cyan-300">
        Effective: {{ artifact.decision?.effectiveStatus ?? "pending" }} | Raw: {{ artifact.decision?.status ?? "pending" }}
      </p>
      <p class="mt-2 text-sm text-slate-300">
        Score: {{ artifact.decision?.score ?? "n/a" }} | Scan: {{ artifact.analysisSummary.scanStatus }}
      </p>
      <p class="mt-2 text-sm text-slate-400">
        Requested: {{ artifact.requestedVersionOrTag }} | Resolved: {{ artifact.resolvedVersionOrDigest ?? "pending" }}
      </p>
      <p class="mt-2 text-xs text-slate-500">
        Updated: {{ artifact.updatedAt ?? "n/a" }}
      </p>
      <p class="mt-2 text-sm text-slate-400">
        Source: {{ artifact.analysisSummary.source }} | Would block in enforce:
        {{ artifact.decision?.status === "blocked" ? "yes" : "no" }}
      </p>
      <p v-if="artifact.identifier.type === 'python'" class="mt-2 text-sm text-slate-400">
        File: {{ artifact.metadataSummary.selectedFile ?? "not selected" }}
        | Kind: {{ artifact.metadataSummary.selectedKind ?? "n/a" }}
        | Runtime: {{ artifact.metadataSummary.runtime ?? "default" }}
      </p>
      <p v-if="artifact.identifier.type === 'docker'" class="mt-2 text-sm text-slate-400">
        Tag: {{ artifact.metadataSummary.requestedTag ?? artifact.identifier.tag ?? "latest" }}
        | Digest: {{ artifact.metadataSummary.immutableDigest ?? "pending" }}
        | Media type: {{ artifact.metadataSummary.mediaType ?? "unknown" }}
      </p>
      <p class="mt-2 text-sm text-slate-400">
        Why blocked: {{ whyBlockedCodes(artifact) }}
      </p>
    </SurfaceCard>
    <SurfaceCard>
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm text-slate-400">
          Showing page {{ page }} of {{ pageCount }}.
          {{ total }} artifacts matched before local scan filtering.
        </p>
        <div class="flex gap-3">
          <button
            class="rounded-full border border-slate-700 px-4 py-2 text-sm text-white disabled:opacity-40"
            :disabled="page === 1"
            @click="previousPage"
          >
            Previous
          </button>
          <button
            class="rounded-full border border-slate-700 px-4 py-2 text-sm text-white disabled:opacity-40"
            :disabled="page >= pageCount"
            @click="nextPage"
          >
            Next
          </button>
        </div>
      </div>
    </SurfaceCard>
  </div>
</template>
