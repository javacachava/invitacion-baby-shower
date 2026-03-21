import { supabase } from '../lib/supabase';
import type { Event } from '../types';

/**
 * Fetch event by ID
 */
export async function fetchEvent(eventId: string): Promise<Event> {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('id', eventId)
    .single();

  if (error) throw error;
  return data as Event;
}

/**
 * Fetch the first (default) event — MVP only has one event
 */
export async function fetchDefaultEvent(): Promise<Event> {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .limit(1)
    .single();

  if (error) throw error;
  return data as Event;
}

/**
 * Update event details (admin only)
 */
export async function updateEvent(eventId: string, updates: Partial<Event>): Promise<Event> {
  const { data, error } = await supabase
    .from('events')
    .update(updates)
    .eq('id', eventId)
    .select()
    .single();

  if (error) throw error;
  return data as Event;
}
