import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

const supabaseUrl = normalizeSupabaseUrl(
  import.meta.env.VITE_SUPABASE_URL as string | undefined
);
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
)?.trim();

function isConfigured(url?: string, key?: string): boolean {
  if (!url || !key) return false;
  if (url.includes('your-project-ref') || key.includes('your-supabase-')) return false;
  // Security boundary: never allow a Supabase secret key in browser code
  if (key.startsWith('sb_secret_')) {
    console.error(
      '[TRACE AI Security] Refusing to initialize browser Supabase client with a secret key (sb_secret_*). Use the publishable key (sb_publishable_*) in VITE_SUPABASE_ANON_KEY.'
    );
    return false;
  }
  return url.startsWith('http');
}

export const isSupabaseClientConfigured = isConfigured(supabaseUrl, supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseClientConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
