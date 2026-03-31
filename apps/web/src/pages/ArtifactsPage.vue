<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import SurfaceCard from "../components/SurfaceCard.vue";
import { api, type ArtifactListItem } from "../services/api";
import { enabledEcosystems, sanitizeEcosystemFilter } from "../services/platform";
import { usePlatformStore } from "../stores/platform";

const artifacts = ref<ArtifactListItem[]>([]);
const page = ref(1);
const total = ref(0);
const limit = ref(12);
const loading = ref(false);
const error = ref("");
const search = ref("");
const status = ref("");
const type = ref("");
const minScore = ref("");
const maxScore = ref("");
const version = ref("");
const dateFrom = ref("");
const dateTo = ref("");
const platform = usePlatformStore();

const enabledTypes = computed(() => enabledEcosystems(platform.features));

const loadArtifacts = async () => {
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
    error.value = nextError instanceof Error ? nextError.message : "Unable to load artifacts";
  } finally {
    loading.value = false;
  }
};

const previousPage = async () => {
  page.value = Math.max(1, page.value - 1);
  await loadArtifacts();
};

const nextPage = async () => {
  if (page.value * limit.value >= total.value) return;
  page.value += 1;
  await loadArtifacts();
};

const whyBlockedCodes = (artifact: ArtifactListItem) =>
  (artifact.analysisSummary.whyBlocked ?? []).map((reason) => reason.code).join(", ") || "n/a";

onMounted(async () => {
  if (!platform.loaded) {
    await platform.hydrate();
  }
  type.value = sanitizeEcosystemFilter(platform.features, type.value);
  await loadArtifacts();
});

watch([search, type, status, minScore, maxScore, version], async () => {
  page.value = 1;
  type.value = sanitizeEcosystemFilter(platform.features, type.value);
  await loadArtifacts();
});

watch([dateFrom, dateTo], async () => {
  page.value = 1;
  await loadArtifacts();
});
</script>

<template>
  <div class="space-y-4">
    <SurfaceCard>
      <div class="grid gap-3 md:grid-cols-8">
        <input
          v-model="search"
          placeholder="Search by name"
          class="rounded-xl bg-slate-950/80 px-3 py-2 text-white"
        />
        <select v-model="type" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
          <option value="">All types</option>
          <option v-for="entry in enabledTypes" :key="entry" :value="entry">{{ entry }}</option>
        </select>
        <select v-model="status" class="rounded-xl bg-slate-950/80 px-3 py-2 text-white">
          <option value="">All statuses</option>
          <option value="approved">approved</option>
          <option value="warn">warn</option>
          <option value="review">review</option>
          <option value="blocked">blocked</option>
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
      <p class="text-sm text-slate-400">Loading artifacts…</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="error">
      <p class="text-sm text-rose-300">{{ error }}</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="artifacts.length === 0">
      <p class="text-sm text-slate-400">No artifacts matched the current filters.</p>
    </SurfaceCard>
    <SurfaceCard v-for="artifact in artifacts" :key="artifact.id">
      <RouterLink :to="`/artifacts/${artifact.id}`" class="text-xl text-white">
        {{ artifact.displayName }}
      </RouterLink>
      <p class="mt-2 text-sm text-slate-300">{{ artifact.catalogKey }}</p>
      <p class="mt-2 text-xs uppercase tracking-[0.2em] text-slate-500">
        {{ artifact.identifier.type ?? artifact.metadataSummary.ecosystem }}
      </p>
      <p class="mt-2 text-sm text-cyan-300">Status: {{ artifact.decision?.effectiveStatus ?? "pending" }}</p>
      <p class="mt-2 text-sm text-slate-300">Score: {{ artifact.decision?.score ?? "n/a" }}</p>
      <p class="mt-2 text-sm text-slate-400">
        Scan: {{ artifact.analysisSummary.scanStatus }} | Source: {{ artifact.analysisSummary.source }}
      </p>
      <p class="mt-2 text-sm text-slate-400">
        Requested: {{ artifact.requestedVersionOrTag }} | Resolved: {{ artifact.resolvedVersionOrDigest ?? "pending" }}
      </p>
      <p class="mt-2 text-xs text-slate-500">
        Updated: {{ artifact.updatedAt ?? "n/a" }}
      </p>
      <p v-if="artifact.identifier.type === 'python'" class="mt-2 text-sm text-slate-400">
        File: {{ artifact.metadataSummary.selectedFile ?? "not selected" }}
        | Kind: {{ artifact.metadataSummary.selectedKind ?? "n/a" }}
        | Runtime: {{ artifact.metadataSummary.runtime ?? "default" }}
        | Yanked files: {{ artifact.metadataSummary.yankedFiles ?? 0 }}
      </p>
      <p v-if="artifact.identifier.type === 'docker'" class="mt-2 text-sm text-slate-400">
        Tag: {{ artifact.metadataSummary.requestedTag ?? artifact.identifier.tag ?? "latest" }}
        | Digest: {{ artifact.metadataSummary.immutableDigest ?? "pending" }}
        | Media type: {{ artifact.metadataSummary.mediaType ?? "unknown" }}
      </p>
      <p v-if="artifact.identifier.type === 'docker'" class="mt-2 text-sm text-slate-400">
        Kind: {{ artifact.metadataSummary.manifestKind ?? "unknown" }}
        | Platforms: {{ artifact.metadataSummary.platformCount ?? "n/a" }}
        | Why blocked: {{ whyBlockedCodes(artifact) }}
      </p>
    </SurfaceCard>
    <SurfaceCard>
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm text-slate-400">
          Showing page {{ page }} of {{ Math.max(1, Math.ceil(total / limit)) }}.
          {{ total }} artifacts matched.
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
            :disabled="page * limit >= total"
            @click="nextPage"
          >
            Next
          </button>
        </div>
      </div>
    </SurfaceCard>
  </div>
</template>
