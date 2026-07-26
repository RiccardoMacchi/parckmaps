import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// =====================================================================
// Client Supabase. Si attiva SOLO se sono presenti le variabili
// d'ambiente VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (file .env).
// In assenza, l'app continua a funzionare in locale (localStorage).
// =====================================================================

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseEnabled = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseEnabled
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
