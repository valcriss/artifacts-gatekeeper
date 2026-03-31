<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import SurfaceCard from "../components/SurfaceCard.vue";
import { api, type ArtifactDetails } from "../services/api";
import { isArtifactEcosystemEnabled } from "../services/platform";
import { useAuthStore } from "../stores/auth";
import { usePlatformStore } from "../stores/platform";

const route = useRoute();
const auth = useAuthStore();
const platform = usePlatformStore();
const artifact = ref<ArtifactDetails | null>(null);
const refreshStatus = ref("");
const requestReason = ref("");
const requestStatus = ref("");
const adminActionStatus = ref("");
const overrideReason = ref("");
const overrideStatus = ref<"approved" | "warn" | "review" | "blocked">("review");
const canInteractWithArtifact = computed(() => {
  if (!artifact.value) return false;
  return isArtifactEcosystemEnabled(platform.features, artifact.value.identifier.type);
});

const loadArtifact = async () => {
  artifact.value = await api.getArtifact(String(route.params.id));
};

const refreshMetadata = async () => {
  if (!artifact.value || !auth.isAdmin) return;
  await api.refreshMetadata(artifact.value.id);
  await loadArtifact();
  refreshStatus.value = "Metadata refreshed";
};

const submitRequest = async () => {
  if (!artifact.value || !auth.isAuthenticated || !requestReason.value.trim()) return;
  requestStatus.value = "";
  try {
    await api.createRequest(artifact.value.id, requestReason.value.trim());
    requestReason.value = "";
    requestStatus.value = "Request submitted";
    await loadArtifact();
  } catch (error) {
    requestStatus.value = error instanceof Error ? error.message : "Unable to submit request";
  }
};

const approveArtifact = async () => {
  if (!artifact.value || !auth.isAdmin) return;
  adminActionStatus.value = "";
  try {
    await api.approveArtifact(artifact.value.id);
    adminActionStatus.value = "Artifact approved";
    await loadArtifact();
  } catch (error) {
    adminActionStatus.value = error instanceof Error ? error.message : "Unable to approve artifact";
  }
};

const blockArtifact = async () => {
  if (!artifact.value || !auth.isAdmin) return;
  adminActionStatus.value = "";
  try {
    await api.blockArtifact(artifact.value.id);
    adminActionStatus.value = "Artifact blocked";
    await loadArtifact();
  } catch (error) {
    adminActionStatus.value = error instanceof Error ? error.message : "Unable to block artifact";
  }
};

const overrideArtifact = async () => {
  if (!artifact.value || !auth.isAdmin || !overrideReason.value.trim()) return;
  adminActionStatus.value = "";
  try {
    await api.overrideArtifact(artifact.value.id, overrideStatus.value, overrideReason.value.trim());
    adminActionStatus.value = `Artifact overridden to ${overrideStatus.value}`;
    overrideReason.value = "";
    await loadArtifact();
  } catch (error) {
    adminActionStatus.value = error instanceof Error ? error.message : "Unable to override artifact";
  }
};

const analysisSummary = (entry: NonNullable<ArtifactDetails["analysisHistory"]>[number]) =>
  (entry.summary.analysis ?? {}) as {
    resolvedVersion?: string;
    resolvedDigest?: string;
    unavailableReason?: string;
    mediaType?: string;
    manifestKind?: string;
    manifestCount?: number;
    platformCount?: number;
    scanHistory?: {
      totalScans: number;
      successfulScans: number;
      lastScanAt?: string;
      lastSuccessfulScanAt?: string;
    };
  };

const resolutionSummary = (entry: NonNullable<ArtifactDetails["analysisHistory"]>[number]) =>
  (entry.summary.resolution ?? {}) as { resolvedVersion?: string };

onMounted(async () => {
  if (!platform.loaded) {
    await platform.hydrate();
  }
  await loadArtifact();
});
</script>

<template>
  <SurfaceCard v-if="artifact">
    <div class="flex items-start justify-between gap-4">
      <div>
        <h2 class="text-3xl text-white">{{ artifact.displayName }}</h2>
        <p class="mt-2 text-slate-300">{{ artifact.catalogKey }}</p>
      </div>
      <button
        v-if="auth.isAdmin"
        class="rounded-xl border border-cyan-300/40 px-4 py-2 text-sm text-cyan-200"
        @click="refreshMetadata"
      >
        Refresh metadata
      </button>
    </div>
    <p v-if="refreshStatus" class="mt-3 text-sm text-cyan-300">{{ refreshStatus }}</p>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Decision Actions</p>
        <p class="mt-2 text-sm text-slate-400">
          Active mode: {{ platform.mode }} | Ecosystem enabled: {{ canInteractWithArtifact ? "yes" : "no" }}
        </p>
        <p v-if="!canInteractWithArtifact" class="mt-2 text-sm text-amber-300">
          Actions are unavailable because this ecosystem is currently disabled.
        </p>
        <p v-if="adminActionStatus" class="mt-2 text-sm text-cyan-300">{{ adminActionStatus }}</p>
        <div v-if="auth.isAdmin" class="mt-4 flex flex-wrap gap-3">
          <button
            class="rounded-full bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950"
            :disabled="!canInteractWithArtifact"
            @click="approveArtifact"
          >
            Approve
          </button>
          <button
            class="rounded-full border border-rose-400 px-4 py-2 text-sm font-medium text-rose-200"
            :disabled="!canInteractWithArtifact"
            @click="blockArtifact"
          >
            Block
          </button>
        </div>
        <div v-if="auth.isAdmin" class="mt-4 grid gap-3 md:grid-cols-[160px_1fr]">
          <select v-model="overrideStatus" class="rounded-xl bg-slate-900 px-3 py-2 text-white">
            <option value="approved">approved</option>
            <option value="warn">warn</option>
            <option value="review">review</option>
            <option value="blocked">blocked</option>
          </select>
          <input
            v-model="overrideReason"
            placeholder="Override reason"
            class="rounded-xl bg-slate-900 px-3 py-2 text-white"
          />
        </div>
        <button
          v-if="auth.isAdmin"
          class="mt-3 rounded-xl border border-cyan-300/40 px-4 py-2 text-sm text-cyan-200"
          :disabled="!canInteractWithArtifact || !overrideReason.trim()"
          @click="overrideArtifact"
        >
          Apply override
        </button>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Approval Request</p>
        <p class="mt-2 text-sm text-slate-400">
          Guests can request an exception directly from this artifact.
        </p>
        <p v-if="!canInteractWithArtifact" class="mt-2 text-sm text-amber-300">
          Requests are unavailable because this ecosystem is currently disabled.
        </p>
        <p v-if="requestStatus" class="mt-2 text-sm text-cyan-300">{{ requestStatus }}</p>
        <textarea
          v-if="auth.isAuthenticated"
          v-model="requestReason"
          placeholder="Explain why this artifact should be allowed"
          class="mt-4 min-h-28 w-full rounded-2xl bg-slate-900 px-3 py-2 text-sm text-white"
        />
        <p v-else class="mt-4 text-sm text-slate-500">Sign in to submit a request.</p>
        <button
          v-if="auth.isAuthenticated"
          class="mt-3 rounded-xl bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950"
          :disabled="!canInteractWithArtifact || !requestReason.trim()"
          @click="submitRequest"
        >
          Submit request
        </button>
      </div>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Decision</p>
        <p class="mt-2 text-sm text-slate-300">Score: {{ artifact.decision?.score ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Calculated: {{ artifact.decision?.status ?? "pending" }}</p>
        <p class="mt-1 text-sm text-slate-300">Effective: {{ artifact.decision?.effectiveStatus ?? "pending" }}</p>
        <p class="mt-1 text-sm text-slate-300">Mode: {{ artifact.decision?.mode ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Source: {{ artifact.decision?.source ?? "n/a" }}</p>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Analysis Summary</p>
        <p class="mt-2 text-sm text-slate-300">Scan status: {{ artifact.analysisSummary.scanStatus }}</p>
        <p class="mt-1 text-sm text-slate-300">Scanner: {{ artifact.analysisSummary.scanner ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Resolved version: {{ artifact.analysisSummary.resolvedVersion ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Resolved digest: {{ artifact.analysisSummary.resolvedDigest ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Media type: {{ artifact.analysisSummary.mediaType ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Manifest kind: {{ artifact.analysisSummary.manifestKind ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Manifest count: {{ artifact.analysisSummary.manifestCount ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Platform count: {{ artifact.analysisSummary.platformCount ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Quarantined: {{ artifact.analysisSummary.quarantined }}</p>
        <p v-if="artifact.analysisSummary.unavailableReason" class="mt-1 text-sm text-rose-300">
          Unavailable: {{ artifact.analysisSummary.unavailableReason }}
        </p>
        <p v-if="artifact.analysisSummary.scanHistory" class="mt-1 text-sm text-slate-300">
          Scan history: {{ artifact.analysisSummary.scanHistory.successfulScans }}/{{ artifact.analysisSummary.scanHistory.totalScans }}
          successful
        </p>
      </div>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Metadata Summary</p>
        <p class="mt-2 text-sm text-slate-300">Ecosystem: {{ artifact.metadataSummary.ecosystem }}</p>
        <p class="mt-1 text-sm text-slate-300">Requested: {{ artifact.requestedVersionOrTag }}</p>
        <p class="mt-1 text-sm text-slate-300">Resolved: {{ artifact.resolvedVersionOrDigest ?? "n/a" }}</p>
        <p class="mt-1 text-sm text-slate-300">Digest: {{ artifact.metadataSummary.immutableDigest ?? "n/a" }}</p>
        <template v-if="artifact.identifier.type === 'python'">
          <p class="mt-1 text-sm text-slate-300">Selected file: {{ artifact.metadataSummary.selectedFile ?? "none" }}</p>
          <p class="mt-1 text-sm text-slate-300">Selected kind: {{ artifact.metadataSummary.selectedKind ?? "n/a" }}</p>
          <p class="mt-1 text-sm text-slate-300">Runtime: {{ artifact.metadataSummary.runtime ?? "default" }}</p>
          <p class="mt-1 text-sm text-slate-300">Platform: {{ artifact.metadataSummary.platform ?? "any" }}</p>
          <p class="mt-1 text-sm text-slate-300">Yanked files: {{ artifact.metadataSummary.yankedFiles ?? 0 }}</p>
        </template>
        <template v-if="artifact.identifier.type === 'docker'">
          <p class="mt-1 text-sm text-slate-300">Requested tag: {{ artifact.metadataSummary.requestedTag ?? artifact.identifier.tag ?? "latest" }}</p>
          <p class="mt-1 text-sm text-slate-300">Media type: {{ artifact.metadataSummary.mediaType ?? "n/a" }}</p>
          <p class="mt-1 text-sm text-slate-300">Manifest kind: {{ artifact.metadataSummary.manifestKind ?? "n/a" }}</p>
          <p class="mt-1 text-sm text-slate-300">Manifest count: {{ artifact.metadataSummary.manifestCount ?? "n/a" }}</p>
          <p class="mt-1 text-sm text-slate-300">Platform count: {{ artifact.metadataSummary.platformCount ?? "n/a" }}</p>
          <p class="mt-1 text-sm text-slate-300">Last resolved at: {{ artifact.metadataSummary.lastResolvedAt ?? "n/a" }}</p>
          <p class="mt-1 text-sm text-slate-300">Last successful scan: {{ artifact.metadataSummary.lastSuccessfulScanAt ?? "n/a" }}</p>
        </template>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Vulnerability Counts</p>
        <div class="mt-3 space-y-2 text-sm text-slate-300">
          <div
            v-for="(value, key) in artifact.analysisSummary.vulnerabilities ?? {}"
            :key="key"
            class="flex justify-between"
          >
            <span>{{ key }}</span>
            <span>{{ value }}</span>
          </div>
        </div>
      </div>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Score Breakdown</p>
        <div class="mt-3 space-y-2 text-sm text-slate-300">
          <div
            v-for="(value, key) in artifact.decision?.breakdown ?? {}"
            :key="key"
            class="flex justify-between"
          >
            <span>{{ key }}</span>
            <span>{{ value }}</span>
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Reasons</p>
        <div class="mt-3 space-y-2">
          <div v-for="reason in artifact.decision?.reasons ?? []" :key="reason.code">
            <p class="text-sm text-white">{{ reason.message }}</p>
            <p class="text-xs text-slate-400">{{ reason.code }} | blocking: {{ reason.blocking ? "yes" : "no" }}</p>
          </div>
        </div>
      </div>
    </div>
    <div
      v-if="(artifact.identifier.type === 'python' || artifact.identifier.type === 'docker') && (artifact.analysisSummary.whyBlocked?.length ?? 0) > 0"
      class="mt-4 rounded-2xl bg-rose-950/40 p-4"
    >
      <p class="text-rose-200">Why Blocked</p>
      <div class="mt-3 space-y-2">
        <div v-for="reason in artifact.analysisSummary.whyBlocked ?? []" :key="reason.code">
          <p class="text-sm text-white">{{ reason.message }}</p>
          <p class="text-xs text-rose-200">{{ reason.code }}</p>
        </div>
      </div>
    </div>
    <div
      v-if="artifact.identifier.type === 'docker'"
      class="mt-4 rounded-2xl bg-slate-950/80 p-4"
    >
      <p class="text-cyan-300">Docker Identity</p>
      <p class="mt-2 text-sm text-slate-300">Repository: {{ artifact.identifier.name }}</p>
      <p class="mt-1 text-sm text-slate-300">Tag: {{ artifact.identifier.tag ?? artifact.metadataSummary.requestedTag ?? "latest" }}</p>
      <p class="mt-1 text-sm text-slate-300">Digest: {{ artifact.identifier.digest ?? artifact.analysisSummary.resolvedDigest ?? "n/a" }}</p>
      <p class="mt-1 text-sm text-slate-300">Manifest kind: {{ artifact.analysisSummary.manifestKind ?? artifact.metadataSummary.manifestKind ?? "n/a" }}</p>
      <p class="mt-1 text-sm text-slate-300">Platforms: {{ artifact.analysisSummary.platformCount ?? artifact.metadataSummary.platformCount ?? "n/a" }}</p>
      <p class="mt-1 text-sm text-slate-300">Scan status: {{ artifact.analysisSummary.scanStatus }}</p>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div
        v-if="artifact.identifier.type === 'python'"
        class="rounded-2xl bg-slate-950/80 p-4 md:col-span-2"
      >
        <p class="text-cyan-300">Python Files</p>
        <div class="mt-3 space-y-3">
          <div
            v-for="file in artifact.artifactFiles ?? []"
            :key="file.name"
            class="rounded-xl border border-slate-800 p-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm text-white">{{ file.name }}</p>
              <p class="text-xs text-slate-400">{{ file.kind }}</p>
            </div>
            <p class="mt-1 text-xs text-slate-400">
              Version: {{ file.version ?? artifact.identifier.version ?? "n/a" }}
            </p>
            <p class="mt-1 text-xs text-slate-400">
              Platform: {{ file.platform ?? "generic" }}
            </p>
            <p class="mt-1 text-xs text-slate-400">
              Requires-Python: {{ file.requiresPython ?? "unspecified" }}
            </p>
            <p class="mt-1 text-xs" :class="file.yanked ? 'text-rose-300' : 'text-emerald-300'">
              Yanked: {{ file.yanked ? "yes" : "no" }}
            </p>
          </div>
        </div>
      </div>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Override History</p>
        <div class="mt-3 space-y-3">
          <div v-for="entry in artifact.overrideHistory ?? []" :key="`${entry.createdBy}-${entry.createdAt}`">
            <p class="text-sm text-white">{{ entry.status }}</p>
            <p class="text-xs text-slate-400">{{ entry.createdBy }} | {{ entry.createdAt }}</p>
            <p class="text-xs text-slate-400">{{ entry.reason }}</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Approvals and Requests</p>
        <div class="mt-3 space-y-3">
          <div v-for="entry in artifact.approvalHistory ?? []" :key="entry.id">
            <p class="text-sm text-white">{{ entry.status }}</p>
            <p class="text-xs text-slate-400">{{ entry.requestedBy }} | {{ entry.artifact?.type ?? "artifact" }}</p>
            <p class="text-xs text-slate-400">{{ entry.reason }}</p>
          </div>
        </div>
      </div>
    </div>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Analysis History</p>
        <div class="mt-3 space-y-3">
          <div v-for="entry in artifact.analysisHistory ?? []" :key="entry.createdAt">
            <p class="text-sm text-white">{{ entry.status ?? "completed" }}</p>
            <p class="text-xs text-slate-400">{{ entry.scanner ?? "scanner" }} | {{ entry.createdAt ?? "unknown" }}</p>
            <p class="text-xs text-slate-400">
              Reference:
              {{ String(
                analysisSummary(entry).resolvedDigest ??
                analysisSummary(entry).resolvedVersion ??
                resolutionSummary(entry).resolvedVersion ??
                "n/a"
              ) }}
            </p>
            <p v-if="analysisSummary(entry).manifestKind" class="text-xs text-slate-400">
              OCI: {{ analysisSummary(entry).manifestKind }}
              | media type: {{ analysisSummary(entry).mediaType ?? "n/a" }}
              | manifests: {{ analysisSummary(entry).manifestCount ?? "n/a" }}
              | platforms: {{ analysisSummary(entry).platformCount ?? "n/a" }}
            </p>
            <p v-if="analysisSummary(entry).scanHistory" class="text-xs text-slate-400">
              Digest history: {{ analysisSummary(entry).scanHistory?.successfulScans }}/{{ analysisSummary(entry).scanHistory?.totalScans }}
              successful
            </p>
            <p v-if="entry.errorMessage" class="text-xs text-rose-300">{{ entry.errorMessage }}</p>
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-slate-950/80 p-4">
        <p class="text-cyan-300">Audit Trail</p>
        <div class="mt-3 space-y-3">
          <div v-for="entry in artifact.auditTrail ?? []" :key="`${entry.action}-${entry.createdAt}`">
            <p class="text-sm text-white">{{ entry.action }}</p>
            <p class="text-xs text-slate-400">{{ entry.actorEmail }} | {{ entry.createdAt }}</p>
          </div>
        </div>
      </div>
    </div>
  </SurfaceCard>
</template>
