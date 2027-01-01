import {createClient, type SupabaseClient} from '@supabase/supabase-js';

function readPublicEnv(viteValue: unknown, envName: string): string {
  if (typeof viteValue === 'string' && viteValue.trim()) {
    return viteValue.trim();
  }

  try {
    if (typeof process !== 'undefined' && process.env) {
      const val = process.env[envName];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  } catch {
    // Ignore in browser runtimes without process
  }

  return '';
}

function isUnsafeSecretKey(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.includes('service_role') || lower.startsWith('sb_secret_');
}

const RAW_SUPABASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_URL
    : undefined;
const RAW_SUPABASE_ANON_KEY =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_ANON_KEY
    : undefined;
const RAW_SUPABASE_PUBLISHABLE_KEY =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    : undefined;

export const SUPABASE_URL: string = readPublicEnv(
  RAW_SUPABASE_URL,
  'VITE_SUPABASE_URL',
).replace(/\/+$/, '');

export const SUPABASE_ANON_KEY: string =
  readPublicEnv(RAW_SUPABASE_ANON_KEY, 'VITE_SUPABASE_ANON_KEY') ||
  readPublicEnv(RAW_SUPABASE_PUBLISHABLE_KEY, 'VITE_SUPABASE_PUBLISHABLE_KEY');

export function isSupabaseConfigured(): boolean {
  return Boolean(
    SUPABASE_URL &&
      SUPABASE_URL.startsWith('https://') &&
      SUPABASE_ANON_KEY &&
      !isUnsafeSecretKey(SUPABASE_ANON_KEY),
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
