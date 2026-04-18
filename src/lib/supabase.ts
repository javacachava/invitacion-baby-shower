import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
const bypassAuthFlag = import.meta.env.VITE_SKIP_AUTH === 'true';

// SEC-009: Fail loudly in production when env vars are missing.
// Previous placeholder URL silently routed traffic to a domain we don't
// control; any misconfiguration now surfaces immediately in the build /
// first request instead of corrupting state.
if (!supabaseUrl || !supabaseAnonKey) {
  if (import.meta.env.PROD) {
    throw new Error(
      '[supabase] FATAL: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing in production build. Check Vercel env vars.'
    );
  }
  // In dev, warn loudly but keep the app bootable with local-stack defaults.
  console.error(
    '[supabase] env vars missing — falling back to local dev stack (http://localhost:54321). Requests will fail until Supabase is configured.'
  );
}

export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'http://localhost:54321',
  supabaseAnonKey || 'dev-only-fallback-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const isDevMode = import.meta.env.DEV;
export const isAuthBypassEnabled = isDevMode && bypassAuthFlag;
export const devBypassAdminId = import.meta.env.VITE_DEFAULT_ADMIN_ID || '00000000-0000-0000-0000-000000000001';
export const devBypassAdminEmail = import.meta.env.VITE_FAKE_USER_EMAIL || 'admin@local.dev';
