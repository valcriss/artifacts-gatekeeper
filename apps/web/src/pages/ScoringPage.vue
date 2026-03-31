<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import SurfaceCard from "../components/SurfaceCard.vue";
import {
  api,
  emptyScoringConfigSnapshot,
  emptyScoringConfigView,
  type ScoringConfigSnapshot,
  type ScoringConfigView
} from "../services/api";
import { useAuthStore } from "../stores/auth";

const auth = useAuthStore();
const scoring = ref<ScoringConfigView>(emptyScoringConfigView());
const draft = ref<ScoringConfigSnapshot>(emptyScoringConfigSnapshot());
const status = ref("");

const simulation = computed(() => ({
  approved: Math.max(0, 100 - (draft.value.thresholds.warn ?? 0)),
  warn: (draft.value.thresholds.review ?? 0) - (draft.value.thresholds.warn ?? 0),
  blocked: 100 - (draft.value.thresholds.block ?? 0)
}));

const syncDraft = (snapshot: ScoringConfigSnapshot) => {
  draft.value = {
    version: snapshot.version,
    createdBy: snapshot.createdBy,
    createdAt: snapshot.createdAt,
    weights: { ...snapshot.weights },
    thresholds: { ...snapshot.thresholds }
  };
};

const setFallback = (message: string) => {
  scoring.value = emptyScoringConfigView();
  syncDraft(scoring.value.active);
  status.value = message;
};

const loadScoring = async () => {
  try {
    scoring.value = await api.getScoring();
    syncDraft(scoring.value.active);
    status.value = "";
  } catch {
    setFallback("Unable to load scoring");
  }
};

const saveScoring = async () => {
  if (!auth.isAdmin) return;
  try {
    scoring.value.active = await api.updateScoring(draft.value);
    await loadScoring();
    status.value = "Configuration saved";
  } catch {
    status.value = "Unable to save scoring";
  }
};

const updateNumber = (
  group: "weights" | "thresholds",
  key: string | number,
  event: Event
) => {
  const value = Number((event.target as HTMLInputElement).value);
  const nextValue = Number.isNaN(value) ? 0 : value;
  if (group === "weights") {
    draft.value.weights[String(key) as keyof ScoringConfigSnapshot["weights"]] = nextValue;
    return;
  }
  draft.value.thresholds[String(key) as keyof ScoringConfigSnapshot["thresholds"]] = nextValue;
};

onMounted(async () => {
  await loadScoring();
});
</script>

<template>
  <SurfaceCard>
    <h2 class="text-2xl text-white">Scoring Configuration</h2>
    <p class="mt-2 text-sm text-slate-400">Admin editable: {{ auth.isAdmin ? "yes" : "no" }}</p>
    <p class="mt-1 text-sm text-slate-400">
      Active version: {{ scoring.active.version }} by {{ scoring.active.createdBy ?? "system" }}
    </p>
    <p class="mt-1 text-sm text-slate-400">
      Shared policy across npm, python, and docker, with Python-specific file compatibility signals and Docker-specific OCI digest, media type, and scan history signals.
    </p>
    <p v-if="status" class="mt-3 text-sm text-cyan-300">{{ status }}</p>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Weights</p>
        <div class="mt-3 grid gap-3">
          <label
            v-for="(value, key) in draft.weights"
            :key="key"
            class="grid gap-2 text-sm text-slate-300"
          >
            <span>{{ key }}</span>
            <input
              :value="value"
              :disabled="!auth.isAdmin"
              type="number"
              class="rounded-xl bg-slate-900 px-3 py-2 text-white"
              @input="updateNumber('weights', key, $event)"
            />
          </label>
        </div>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Thresholds</p>
        <div class="mt-3 grid gap-3">
          <label
            v-for="(value, key) in draft.thresholds"
            :key="key"
            class="grid gap-2 text-sm text-slate-300"
          >
            <span>{{ key }}</span>
            <input
              :value="value"
              :disabled="!auth.isAdmin"
              type="number"
              class="rounded-xl bg-slate-900 px-3 py-2 text-white"
              @input="updateNumber('thresholds', key, $event)"
            />
          </label>
        </div>
      </div>
    </div>
    <div class="mt-4 flex gap-3">
      <button
        :disabled="!auth.isAdmin"
        class="rounded-xl bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
        @click="saveScoring"
      >
        Save
      </button>
      <button
        class="rounded-xl border border-white/15 px-4 py-2 text-sm text-slate-200"
        @click="loadScoring"
      >
        Reload
      </button>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-3">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Simulation: approved</p>
        <p class="mt-2 text-2xl text-emerald-300">{{ simulation.approved }}</p>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Simulation: warn</p>
        <p class="mt-2 text-2xl text-amber-300">{{ simulation.warn }}</p>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Simulation: blocked</p>
        <p class="mt-2 text-2xl text-rose-300">{{ simulation.blocked }}</p>
        <p class="mt-2 text-xs text-slate-400">
          Python and Docker artifacts can also be blocked directly by hard rules before score thresholds apply.
        </p>
      </div>
    </div>
    <div class="mt-4 rounded-2xl bg-slate-950/80 p-4">
      <div class="flex items-center justify-between gap-4">
        <div>
          <p class="text-sm font-medium text-white">Live Preview</p>
          <p class="mt-1 text-xs text-slate-400">
            Current latest states grouped by their effective decision outcome.
          </p>
        </div>
        <p class="text-xs text-slate-500">sample size: {{ scoring.insights.preview.sampleSize }}</p>
      </div>
      <div class="mt-4 grid gap-3 md:grid-cols-4">
        <div class="rounded-xl border border-white/10 p-3">
          <p class="text-xs uppercase tracking-[0.2em] text-emerald-300">Approved</p>
          <p class="mt-2 text-2xl text-white">{{ scoring.insights.preview.approved }}</p>
        </div>
        <div class="rounded-xl border border-white/10 p-3">
          <p class="text-xs uppercase tracking-[0.2em] text-amber-300">Warn</p>
          <p class="mt-2 text-2xl text-white">{{ scoring.insights.preview.warn }}</p>
        </div>
        <div class="rounded-xl border border-white/10 p-3">
          <p class="text-xs uppercase tracking-[0.2em] text-cyan-300">Review</p>
          <p class="mt-2 text-2xl text-white">{{ scoring.insights.preview.review }}</p>
        </div>
        <div class="rounded-xl border border-white/10 p-3">
          <p class="text-xs uppercase tracking-[0.2em] text-rose-300">Blocked</p>
          <p class="mt-2 text-2xl text-white">{{ scoring.insights.preview.blocked }}</p>
        </div>
      </div>
    </div>
    <div class="mt-4 rounded-2xl bg-slate-950/80 p-4">
      <p class="text-sm font-medium text-white">Configuration History</p>
      <div class="mt-3 space-y-3">
        <div v-for="entry in scoring.history" :key="entry.version" class="rounded-xl border border-white/10 p-3">
          <p class="text-sm text-white">Version {{ entry.version }}</p>
          <p class="text-xs text-slate-400">{{ entry.createdBy ?? "system" }} | {{ entry.createdAt ?? "n/a" }}</p>
          <p class="mt-2 text-xs text-slate-400">
            warn={{ entry.thresholds.warn }} review={{ entry.thresholds.review }} block={{ entry.thresholds.block }}
          </p>
        </div>
      </div>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Common Penalties</p>
        <div class="mt-3 space-y-3">
          <div
            v-for="penalty in scoring.insights.commonPenalties"
            :key="penalty.code"
            class="rounded-xl border border-white/10 p-3"
          >
            <p class="text-sm text-white">{{ penalty.message }}</p>
            <p class="mt-1 text-xs text-slate-400">
              {{ penalty.code }} | count={{ penalty.count }} | blocking={{ penalty.blocking ? "yes" : "no" }}
            </p>
          </div>
          <p v-if="scoring.insights.commonPenalties.length === 0" class="text-sm text-slate-400">
            No penalty insights available yet.
          </p>
        </div>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-sm font-medium text-white">Criteria Impact</p>
        <div class="mt-3 space-y-2 text-sm text-slate-300">
          <div
            v-for="(value, key) in scoring.insights.criteriaImpact"
            :key="key"
            class="flex justify-between"
          >
            <span>{{ key }}</span>
            <span>{{ value }}</span>
          </div>
        </div>
      </div>
    </div>
  </SurfaceCard>
</template>
