<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import SurfaceCard from "../components/SurfaceCard.vue";
import { api, type ApprovalRequestView } from "../services/api";
import { useAuthStore } from "../stores/auth";

const route = useRoute();
const requests = ref<ApprovalRequestView[]>([]);
const auth = useAuthStore();
const status = ref("");
const loading = ref(false);
const error = ref("");
const actionStatus = ref("");
const reviewComments = ref<Record<string, string>>({});

const filteredRequests = computed(() =>
  requests.value.filter((request: ApprovalRequestView) => (status.value ? request.status === status.value : true))
);

const loadRequests = async () => {
  if (!auth.isAuthenticated) {
    requests.value = [];
    reviewComments.value = {};
    error.value = "";
    loading.value = false;
    return;
  }
  loading.value = true;
  error.value = "";
  try {
    requests.value = auth.isAdmin ? await api.getRequests() : await api.getMyRequests();
    reviewComments.value = buildReviewComments(requests.value);
  } catch (nextError) {
    requests.value = [];
    error.value = nextError instanceof Error ? nextError.message : "Unable to load requests";
  } finally {
    loading.value = false;
  }
};

const reviewRequest = async (id: string, nextStatus: "approved" | "rejected") => {
  const reviewComment = reviewComments.value[id] ?? defaultComment(nextStatus);
  actionStatus.value = "";
  await api.reviewRequest(id, nextStatus, reviewComment);
  actionStatus.value = `Request ${nextStatus}`;
  await loadRequests();
};

const defaultComment = (status: "approved" | "rejected") =>
  status === "approved" ? "Approved by admin" : "Rejected by admin";

const buildReviewComments = (items: ApprovalRequestView[]) =>
  Object.fromEntries(items.map((item) => [item.id, item.reviewComment ?? defaultComment("approved")]));

onMounted(async () => {
  await loadRequests();
});
</script>

<template>
  <div class="space-y-4">
    <SurfaceCard v-if="!auth.isAuthenticated">
      <p v-if="route.query.authMessage" class="text-sm text-amber-300">{{ route.query.authMessage }}</p>
      <p class="text-sm text-slate-300">Sign in to view your approval requests.</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="loading">
      <p class="text-sm text-slate-400">Loading requests...</p>
    </SurfaceCard>
    <SurfaceCard v-else-if="error">
      <p class="text-sm text-rose-300">{{ error }}</p>
    </SurfaceCard>
    <SurfaceCard v-if="auth.isAuthenticated">
      <p class="text-xs uppercase tracking-[0.2em] text-cyan-300">
        {{ auth.isAdmin ? "Admin queue" : "My requests" }}
      </p>
      <select v-model="status" class="mt-3 rounded-xl bg-slate-950/80 px-3 py-2 text-white">
        <option value="">All requests</option>
        <option value="pending">pending</option>
        <option value="approved">approved</option>
        <option value="rejected">rejected</option>
      </select>
      <p v-if="actionStatus" class="mt-3 text-sm text-cyan-300">{{ actionStatus }}</p>
    </SurfaceCard>
    <SurfaceCard v-if="auth.isAuthenticated && !loading && !error && filteredRequests.length === 0">
      <p class="text-sm text-slate-400">No requests matched the current filter.</p>
    </SurfaceCard>
    <SurfaceCard v-for="request in filteredRequests" :key="request.id">
      <RouterLink
        :to="`/artifacts/${request.artifactId}`"
        class="text-white underline-offset-4 hover:underline"
      >
        {{ request.artifact?.displayName ?? request.artifactId }}
      </RouterLink>
      <p class="mt-2 text-sm text-slate-500">{{ request.artifact?.catalogKey ?? request.artifactId }}</p>
      <p v-if="request.artifact?.type" class="mt-2 text-xs uppercase tracking-[0.2em] text-slate-500">
        {{ request.artifact.type }}
      </p>
      <p
        v-if="request.artifact?.resolvedVersionOrDigest ?? request.artifact?.requestedVersionOrTag"
        class="mt-2 text-xs text-slate-500"
      >
        Reference: {{ request.artifact?.resolvedVersionOrDigest ?? request.artifact?.requestedVersionOrTag }}
      </p>
      <p class="mt-2 text-sm text-slate-400">
        {{ auth.isAdmin ? `Requested by ${request.requestedBy}` : "Requested by you" }}
      </p>
      <p v-if="request.createdAt" class="mt-2 text-xs text-slate-500">Created at {{ request.createdAt }}</p>
      <p class="mt-2 text-slate-300">{{ request.reason }}</p>
      <p class="mt-2 text-cyan-300">{{ request.status }}</p>
      <p v-if="request.reviewedBy" class="mt-2 text-sm text-slate-400">Reviewed by {{ request.reviewedBy }}</p>
      <p v-if="request.reviewComment" class="mt-2 text-sm text-slate-400">
        {{ request.reviewComment }}
      </p>
      <textarea
        v-if="request.status === 'pending' && auth.isAdmin"
        v-model="reviewComments[request.id]"
        class="mt-4 min-h-24 w-full rounded-2xl bg-slate-950/80 px-3 py-2 text-sm text-white"
      />
      <div v-if="request.status === 'pending' && auth.isAdmin" class="mt-4 flex gap-3">
        <button
          class="rounded-full bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950"
          @click="reviewRequest(request.id, 'approved')"
        >
          Approve
        </button>
        <button
          class="rounded-full border border-rose-400 px-4 py-2 text-sm font-medium text-rose-200"
          @click="reviewRequest(request.id, 'rejected')"
        >
          Reject
        </button>
      </div>
    </SurfaceCard>
  </div>
</template>
