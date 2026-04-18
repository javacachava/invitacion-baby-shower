import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
const bypassAuthFlag = import.meta.env.VITE_SKIP_AUTH === 'true';

// Android WebView evicts localStorage when the OS reclaims the app process,
// so a user who closes the APK loses their session. @capacitor/preferences
// maps to SharedPreferences on Android (survives process kill + reboot).
// Web builds keep localStorage — no behavior change on Vercel.
const nativeAuthStorage = {
  getItem: async (key: string) => (await Preferences.get({ key })).value,
  setItem: async (key: string, value: string) => {
    await Preferences.set({ key, value });
  },
  removeItem: async (key: string) => {
    await Preferences.remove({ key });
  },
};

const authStorage = Capacitor.isNativePlatform() ? nativeAuthStorage : undefined;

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
      storage: authStorage,
      storageKey: 'babypass.auth',
    },
  }
);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const isDevMode = import.meta.env.DEV;
export const isAuthBypassEnabled = isDevMode && bypassAuthFlag;
export const devBypassAdminId = import.meta.env.VITE_DEFAULT_ADMIN_ID || '00000000-0000-0000-0000-000000000001';
export const devBypassAdminEmail = import.meta.env.VITE_FAKE_USER_EMAIL || 'admin@local.dev';
