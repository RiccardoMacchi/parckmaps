import { create } from 'zustand';
import { authService, AuthError, type AuthUser } from '@/services/auth';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

const DEMO = { name: 'Atleta Demo', email: 'demo@sportlands.app', password: 'demo1234' };

interface AuthState {
  user: AuthUser | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;

  init: () => Promise<void>;
  register: (input: RegisterInput) => Promise<boolean>;
  login: (email: string, password: string) => Promise<boolean>;
  demo: () => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  initialized: false,
  loading: false,
  error: null,

  // Ripristina la sessione all'avvio dell'app. Se Supabase non è
  // configurato l'app arriva comunque alla schermata di accesso.
  init: async () => {
    let user: AuthUser | null = null;
    try {
      user = await authService.getCurrentUser();
    } catch {
      user = null;
    }
    set({ user, initialized: true });
  },

  register: async ({ name, email, password }) => {
    set({ loading: true, error: null });
    try {
      const user = await authService.register(name, email, password);
      set({ user, loading: false });
      return true;
    } catch (e) {
      const message =
        e instanceof AuthError ? e.message : 'Errore durante la registrazione';
      set({ error: message, loading: false });
      return false;
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const user = await authService.login(email, password);
      set({ user, loading: false });
      return true;
    } catch (e) {
      const message =
        e instanceof AuthError ? e.message : 'Errore durante l’accesso';
      set({ error: message, loading: false });
      return false;
    }
  },

  // Account dimostrativo condiviso: accede o lo crea al primo utilizzo.
  demo: async () => {
    set({ loading: true, error: null });
    try {
      let user: AuthUser;
      try {
        user = await authService.login(DEMO.email, DEMO.password);
      } catch {
        user = await authService.register(DEMO.name, DEMO.email, DEMO.password);
      }
      set({ user, loading: false });
      return true;
    } catch (e) {
      const message =
        e instanceof AuthError ? e.message : 'Errore account demo';
      set({ error: message, loading: false });
      return false;
    }
  },

  logout: async () => {
    await authService.logout();
    set({ user: null });
  },

  clearError: () => set({ error: null }),
}));
