// =====================================================================
// Auth Service — autenticazione tramite Supabase (unico backend).
// =====================================================================

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export class AuthError extends Error {
  code:
    | 'email_taken'
    | 'invalid_credentials'
    | 'not_found'
    | 'weak_password'
    | 'invalid_email'
    | 'rate_limited'
    | 'email_unconfirmed';
  constructor(code: AuthError['code'], message: string) {
    super(message);
    this.code = code;
    this.name = 'AuthError';
  }
}

export interface AuthService {
  register(name: string, email: string, password: string): Promise<AuthUser>;
  login(email: string, password: string): Promise<AuthUser>;
  logout(): Promise<void>;
  getCurrentUser(): Promise<AuthUser | null>;
}

import { supabase } from '@/services/supabase';
import type { User } from '@supabase/supabase-js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const mapUser = (u: User): AuthUser => ({
  id: u.id,
  name: (u.user_metadata?.name as string) || u.email?.split('@')[0] || 'Atleta',
  email: u.email ?? '',
  createdAt: u.created_at ?? new Date().toISOString(),
});

// Riconosce il rate limit (429) di Supabase e lo trasforma in un errore chiaro.
const isRateLimit = (e: { status?: number; message?: string }): boolean =>
  e?.status === 429 || /rate limit|too many|429/i.test(e?.message ?? '');

export class SupabaseAuthService implements AuthService {
  private get client() {
    if (!supabase) throw new AuthError('not_found', 'Supabase non configurato');
    return supabase;
  }

  async register(name: string, email: string, password: string): Promise<AuthUser> {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) throw new AuthError('invalid_email', 'Email non valida');
    if (password.length < 6)
      throw new AuthError('weak_password', 'La password deve avere almeno 6 caratteri');

    const { data, error } = await this.client.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { name: name.trim() || cleanEmail.split('@')[0] } },
    });
    if (error) {
      if (isRateLimit(error))
        throw new AuthError(
          'rate_limited',
          'Troppi tentativi: Supabase ha applicato un limite. Attendi qualche minuto e riprova.'
        );
      const taken = /registered|already/i.test(error.message);
      throw new AuthError(taken ? 'email_taken' : 'invalid_email', error.message);
    }
    if (!data.user) throw new AuthError('invalid_email', 'Registrazione non riuscita');
    // Se la conferma email è attiva non c'è sessione: lo segnaliamo chiaramente.
    if (!data.session) {
      throw new AuthError(
        'email_unconfirmed',
        'Conferma l’email per attivare l’account, oppure disattiva "Confirm email" in Supabase.'
      );
    }
    return mapUser(data.user);
  }

  async login(email: string, password: string): Promise<AuthUser> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      if (isRateLimit(error))
        throw new AuthError(
          'rate_limited',
          'Troppi tentativi: attendi qualche minuto e riprova.'
        );
      throw new AuthError('invalid_credentials', 'Credenziali non valide');
    }
    if (!data.user) throw new AuthError('invalid_credentials', 'Credenziali non valide');
    return mapUser(data.user);
  }

  async logout(): Promise<void> {
    await this.client.auth.signOut();
  }

  async getCurrentUser(): Promise<AuthUser | null> {
    const { data } = await this.client.auth.getSession();
    return data.session?.user ? mapUser(data.session.user) : null;
  }
}

// Unico backend: Supabase.
export const authService: AuthService = new SupabaseAuthService();
