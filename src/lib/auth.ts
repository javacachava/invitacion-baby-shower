import type { Session, User } from '@supabase/supabase-js';
import { supabase, isAuthBypassEnabled, devBypassAdminEmail, devBypassAdminId } from './supabase';

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (isAuthBypassEnabled) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getSession() {
  if (isAuthBypassEnabled) {
    return { user: { id: devBypassAdminId, email: devBypassAdminEmail } } as Session;
  }

  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  return session;
}

export async function getCurrentUser() {
  if (isAuthBypassEnabled) {
    return { id: devBypassAdminId, email: devBypassAdminEmail } as User;
  }

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  return user;
}

export function onAuthStateChange(callback: (session: unknown) => void) {
  return supabase.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
}
