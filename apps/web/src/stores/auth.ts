import { defineStore } from "pinia";
import {
  api,
  clearStoredAuthSession,
  readStoredAuthSession,
  writeStoredAuthSession,
  type AuthSession
} from "../services/api";

interface AuthState {
  email: string | null;
  role: "guest" | "admin" | null;
  token: string | null;
  hydrated: boolean;
}

const readStorage = () => {
  const session = readStoredAuthSession();
  return {
    email: session?.user.email ?? null,
    role: session?.user.role ?? null,
    token: session?.token ?? null,
    hydrated: false
  };
};

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => readStorage(),
  getters: {
    isAuthenticated: (state) => Boolean(state.token),
    isAdmin: (state) => state.role === "admin"
  },
  actions: {
    setSession(input: AuthSession) {
      this.email = input.user.email;
      this.role = input.user.role;
      this.token = input.token;
      this.hydrated = true;
      writeStoredAuthSession(input);
    },
    clearSession() {
      this.email = null;
      this.role = null;
      this.token = null;
      this.hydrated = true;
      clearStoredAuthSession();
    },
    async hydrateSession() {
      if (this.hydrated) return;
      const stored = readStoredAuthSession();
      if (!stored) {
        this.hydrated = true;
        return;
      }
      try {
        const user = await api.getSession();
        this.setSession({ token: stored.token, user });
      } catch {
        this.clearSession();
      }
    }
  }
});
