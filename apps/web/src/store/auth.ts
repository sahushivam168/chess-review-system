import { create } from "zustand";
import { api } from "../api/client";

interface AuthState {
  admin: { id: string; email: string; displayName: string } | null;
  loading: boolean;
  bootstrapped: boolean;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  admin: null,
  loading: false,
  bootstrapped: false,
  bootstrap: async () => {
    try {
      const me = await api.me();
      set({ admin: me, bootstrapped: true });
    } catch {
      set({ admin: null, bootstrapped: true });
    }
  },
  login: async (email, password) => {
    set({ loading: true });
    try {
      const me = await api.login(email, password);
      set({ admin: me });
    } finally {
      set({ loading: false });
    }
  },
  logout: async () => {
    await api.logout();
    set({ admin: null });
  },
}));
