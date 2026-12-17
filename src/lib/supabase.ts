import {createClient, type SupabaseClient} from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://sjpijizgmloeijjlcuta.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_F9jwVchPfkWBWEcQBszf5g_iosj7Ris';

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

export const SUPABASE_URL: string = (
  readPublicEnv('VITE_SUPABASE_URL') ||
  readPublicEnv('NEXT_PUBLIC_SUPABASE_URL') ||
  DEFAULT_SUPABASE_URL
).replace(/\/+$/, '');

export const SUPABASE_ANON_KEY: string =
  readPublicEnv('VITE_SUPABASE_ANON_KEY') ||
  readPublicEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
  DEFAULT_SUPABASE_ANON_KEY;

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

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: typeof window !== 'undefined',
    autoRefreshToken: typeof window !== 'undefined',
    detectSessionInUrl: typeof window !== 'undefined',
    flowType: 'pkce',
  },
});
