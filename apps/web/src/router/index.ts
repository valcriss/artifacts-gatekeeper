import { createRouter, createWebHistory } from "vue-router";
import ArtifactDetailsPage from "../pages/ArtifactDetailsPage.vue";
import AdminArtifactsPage from "../pages/AdminArtifactsPage.vue";
import ArtifactsPage from "../pages/ArtifactsPage.vue";
import DashboardPage from "../pages/DashboardPage.vue";
import RequestsPage from "../pages/RequestsPage.vue";
import ScoringPage from "../pages/ScoringPage.vue";
import { readStoredAuthSession } from "../services/api";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", component: DashboardPage },
    { path: "/artifacts", component: ArtifactsPage },
    { path: "/artifacts/:id", component: ArtifactDetailsPage },
    { path: "/admin/artifacts", component: AdminArtifactsPage, meta: { requiresAdmin: true } },
    { path: "/requests", component: RequestsPage },
    { path: "/scoring", component: ScoringPage, meta: { requiresAdmin: true } }
  ]
});

router.beforeEach((to) => {
  if (!to.meta.requiresAdmin) return true;
  const session = readStoredAuthSession();
  if (session?.user.role === "admin") return true;
  return {
    path: "/",
    query: {
      authMessage: "Admin access required"
    }
  };
});
