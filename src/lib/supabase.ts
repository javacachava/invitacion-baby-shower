import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const bypassAuthFlag = import.meta.env.VITE_SKIP_AUTH === 'true';

// Create client even with empty strings — individual calls will fail gracefully
// This prevents the app from crashing at module-load time when env vars are missing
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const isDevMode = import.meta.env.DEV;
export const isAuthBypassEnabled = isDevMode && bypassAuthFlag;
export const devBypassAdminId = import.meta.env.VITE_DEFAULT_ADMIN_ID || '00000000-0000-0000-0000-000000000001';
export const devBypassAdminEmail = import.meta.env.VITE_FAKE_USER_EMAIL || 'admin@local.dev';
