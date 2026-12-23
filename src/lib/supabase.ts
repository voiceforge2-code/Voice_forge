import {createClient, type SupabaseClient} from '@supabase/supabase-js';

function readPublicEnv(name: string): string {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      const val = (import.meta.env as Record<string, unknown>)[name];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  } catch {
    // Ignore when import.meta.env is unavailable
  }

  try {
    if (typeof process !== 'undefined' && process.env) {
      const val = process.env[name];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  } catch {
    // Ignore in browser runtimes without process
  }

  return '';
}

export const SUPABASE_URL: string = readPublicEnv('VITE_SUPABASE_URL').replace(/\/+$/, '');

export const SUPABASE_ANON_KEY: string = readPublicEnv('VITE_SUPABASE_ANON_KEY');

export function isSupabaseConfigured(): boolean {
  return Boolean(
    SUPABASE_URL &&
      SUPABASE_URL.startsWith('https://') &&
      SUPABASE_ANON_KEY &&
      !SUPABASE_ANON_KEY.toLowerCase().includes('service_role'),
  );
}

export function getSupabaseConfig(): {
  url: string;
  anonKey: string;
  configured: boolean;
} {
  return {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
    configured: isSupabaseConfigured(),
  };
}

// Guard createClient when env vars are unset (e.g. local dev without .env or unconfigured build)
// so importing supabase never crashes the entire app on load.
const SAFE_PLACEHOLDER_URL = 'https://unconfigured.invalid';
const SAFE_PLACEHOLDER_KEY = 'unconfigured-anon-key';

export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured() ? SUPABASE_URL : SAFE_PLACEHOLDER_URL,
  isSupabaseConfigured() ? SUPABASE_ANON_KEY : SAFE_PLACEHOLDER_KEY,
  {
    auth: {
      persistSession: typeof window !== 'undefined' && isSupabaseConfigured(),
      autoRefreshToken: typeof window !== 'undefined' && isSupabaseConfigured(),
      detectSessionInUrl: typeof window !== 'undefined' && isSupabaseConfigured(),
      flowType: 'pkce',
    },
  },
);
