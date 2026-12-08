import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ConfigBanner() {
  const { configStatus } = useAuth();
  if (!configStatus) return null;

  const missingSupabase =
    !configStatus.supabaseConfigured || !configStatus.supabaseAuthConfigured;
  const missingGemini = !configStatus.geminiConfigured;

  if (!missingSupabase && !missingGemini) return null;

  return (
    <div
      role="status"
      className="border-b px-4 py-2 text-xs"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--warning) 9%, var(--surface))',
        borderColor: 'color-mix(in srgb, var(--warning) 28%, var(--border))',
        color: 'var(--text)',
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2">
        <AlertTriangle
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: 'var(--warning)' }}
        />
        <div className="flex flex-wrap gap-x-2 gap-y-0.5">
          <span className="font-semibold">Environment notice:</span>
          {missingSupabase && (
            <span>
              Configure <code className="font-mono">VITE_SUPABASE_URL</code>,{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>, and{' '}
              <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in <code className="font-mono">.env</code>.
            </span>
          )}
          {missingGemini && (
            <span>
              <code className="font-mono">GEMINI_API_KEY</code> is not set — AI matching uses deterministic scoring fallback.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
