import dotenv from 'dotenv';
import type { ConfigStatus } from '../../shared/types.js';

dotenv.config();

function normalizeSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

export function getEnv() {
  const rawCors = (process.env.CORS_ORIGIN || '').trim();
  const corsOrigins = rawCors
    ? rawCors
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    port: Number(process.env.PORT || 8080),
    nodeEnv: process.env.NODE_ENV || 'development',
    corsOrigin: corsOrigins[0] || 'http://localhost:5173',
    corsOrigins,
    hasExplicitCorsOrigin: corsOrigins.length > 0,
    supabaseUrl: normalizeSupabaseUrl(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
    ),
    supabaseAnonKey: (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim(),
    supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'item-images',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    verificationMaxAttempts: Number(process.env.VERIFICATION_MAX_ATTEMPTS || 3),
    verificationAutoApproveThreshold: Number(
      process.env.VERIFICATION_AUTO_APPROVE_THRESHOLD || 0.85
    ),
    verificationEscalateThreshold: Number(
      process.env.VERIFICATION_ESCALATE_THRESHOLD || 0.45
    ),
  };
}

function isPlaceholder(val: string): boolean {
  if (!val) return true;
  const lower = val.toLowerCase();
  return (
    lower.includes('your-project-ref') ||
    lower.includes('your-supabase-') ||
    lower.includes('your-gemini-') ||
    lower === 'changeme'
  );
}

export function getConfigStatus(): ConfigStatus {
  const env = getEnv();
  const supabaseUrlOk = !isPlaceholder(env.supabaseUrl) && env.supabaseUrl.startsWith('http');
  const anonOk = !isPlaceholder(env.supabaseAnonKey);
  const serviceOk = !isPlaceholder(env.supabaseServiceRoleKey);
  const geminiOk = !isPlaceholder(env.geminiApiKey);

  return {
    supabaseConfigured: supabaseUrlOk && serviceOk,
    supabaseAuthConfigured: supabaseUrlOk && anonOk,
    storageConfigured: supabaseUrlOk && serviceOk && Boolean(env.storageBucket),
    geminiConfigured: geminiOk,
    geminiModel: env.geminiModel,
  };
}
