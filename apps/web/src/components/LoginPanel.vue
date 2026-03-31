<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { api } from "../services/api";
import { isDemoLoginEnabled } from "../services/runtime";
import { useAuthStore } from "../stores/auth";

const auth = useAuthStore();
const route = useRoute();
const email = ref("");
const password = ref("");
const error = ref("");
const demoLoginEnabled = isDemoLoginEnabled(__DEV_DEFAULT_LOGIN__, __APP_IS_DEV__);
const authMessage = computed(() =>
  typeof route.query.authMessage === "string" ? route.query.authMessage : ""
);

const login = async () => {
  try {
    const result = await api.login(email.value, password.value);
    auth.setSession(result);
    error.value = "";
  } catch {
    error.value = "Login failed";
  }
};

const useDemo = (role: "admin" | "guest") => {
  if (!demoLoginEnabled) return;
  email.value = role === "admin" ? "admin@gatekeeper.local" : "guest@gatekeeper.local";
  password.value = role === "admin" ? "admin123" : "guest123";
};

const logout = () => auth.clearSession();
</script>

<template>
  <div class="rounded-3xl border border-white/10 bg-white/5 p-4">
    <p class="text-sm text-slate-300">Session</p>
    <p class="mt-1 text-xs text-slate-400">{{ auth.email ?? "No active login" }}</p>
    <p class="mt-1 text-xs text-slate-500">Role: {{ auth.role ?? "guest" }}</p>
    <p v-if="authMessage" class="mt-2 text-sm text-amber-300">{{ authMessage }}</p>
    <p v-if="error" class="mt-2 text-sm text-rose-300">{{ error }}</p>
    <div class="mt-3 grid gap-2 md:grid-cols-3">
      <input v-model="email" placeholder="Email" class="rounded-xl bg-slate-950/80 px-3 py-2 text-sm text-white" />
      <input
        v-model="password"
        type="password"
        placeholder="Password"
        class="rounded-xl bg-slate-950/80 px-3 py-2 text-sm text-white"
      />
      <button
        class="rounded-xl bg-cyan-300 px-3 py-2 text-sm font-semibold text-slate-950"
        @click="login"
      >
        Login
      </button>
    </div>
    <div v-if="demoLoginEnabled && !auth.isAuthenticated" class="mt-3 flex gap-3 text-xs">
      <button class="text-cyan-300 underline-offset-4 hover:underline" @click="useDemo('admin')">
        Use demo admin
      </button>
      <button class="text-cyan-300 underline-offset-4 hover:underline" @click="useDemo('guest')">
        Use demo guest
      </button>
    </div>
    <button
      v-if="auth.isAuthenticated"
      class="mt-3 rounded-xl border border-white/15 px-3 py-2 text-sm text-slate-200"
      @click="logout"
    >
      Logout
    </button>
  </div>
</template>
