import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getConfigStatus, getEnv } from '../config/env.js';

let cachedServiceClient: SupabaseClient | null = null;

export function getServiceSupabase(): SupabaseClient {
  const status = getConfigStatus();
  if (!status.supabaseConfigured) {
    throw new AppNotConfiguredError(
      'SUPABASE_NOT_CONFIGURED',
      'Supabase server credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are not configured.'
    );
  }
  if (!cachedServiceClient) {
    const env = getEnv();
    cachedServiceClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedServiceClient;
}

export function createAnonSupabase(): SupabaseClient {
  const status = getConfigStatus();
  if (!status.supabaseAuthConfigured) {
    throw new AppNotConfiguredError(
      'SUPABASE_AUTH_NOT_CONFIGURED',
      'Supabase auth credentials (SUPABASE_URL and SUPABASE_ANON_KEY) are not configured.'
    );
  }
  const env = getEnv();
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export class AppNotConfiguredError extends Error {
  code: string;
  statusCode = 503;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'AppNotConfiguredError';
  }
}
