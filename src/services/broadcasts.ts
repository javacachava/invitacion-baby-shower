import { supabase } from '../lib/supabase';

export type RecipientFilterKind = 'all' | 'group' | 'status';

export interface RecipientFilter {
  kind: RecipientFilterKind;
  group?: string;
  status?: 'invited' | 'confirmed' | 'declined' | 'attended';
}

export interface Broadcast {
  id: string;
  event_id: string;
  name: string;
  template: string;
  recipient_filter: RecipientFilter;
  recipient_count: number;
  sent_count: number;
  sent_at: string | null;
  created_at: string;
}

export async function listBroadcasts(eventId: string): Promise<Broadcast[]> {
  const { data, error } = await supabase
    .from('broadcasts')
    .select('*')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []) as Broadcast[];
}

export async function createBroadcast(
  input: Omit<Broadcast, 'id' | 'created_at' | 'sent_at' | 'sent_count'>
): Promise<Broadcast> {
  const { data, error } = await supabase
    .from('broadcasts')
    .insert({
      event_id: input.event_id,
      name: input.name,
      template: input.template,
      recipient_filter: input.recipient_filter,
      recipient_count: input.recipient_count,
    })
    .select()
    .single();
  if (error) throw error;
  return data as Broadcast;
}

export async function markBroadcastSent(id: string, sentCount: number): Promise<void> {
  const { error } = await supabase
    .from('broadcasts')
    .update({ sent_at: new Date().toISOString(), sent_count: sentCount })
    .eq('id', id);
  if (error) throw error;
}

export async function incrementBroadcastSent(id: string, currentSent: number): Promise<void> {
  const { error } = await supabase
    .from('broadcasts')
    .update({ sent_count: currentSent + 1, sent_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteBroadcast(id: string): Promise<void> {
  const { error } = await supabase.from('broadcasts').delete().eq('id', id);
  if (error) throw error;
}
