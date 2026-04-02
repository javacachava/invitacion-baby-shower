import { supabase } from '../lib/supabase';
import type { Guest, GuestWithRedemptions } from '../types';

export async function fetchGuestByToken(token: string): Promise<GuestWithRedemptions> {
  const { data, error } = await supabase
    .from('guests')
    .select('*, redemptions(*)')
    .eq('token', token)
    .single();
  if (error) throw error;
  return data as GuestWithRedemptions;
}

export async function fetchAllGuests(eventId: string): Promise<GuestWithRedemptions[]> {
  const { data, error } = await supabase
    .from('guests')
    .select('*, redemptions(*)')
    .eq('event_id', eventId)
    .order('name');
  if (error) throw error;
  return (data || []) as GuestWithRedemptions[];
}

export async function createGuest(
  guest: Pick<Guest, 'event_id' | 'name'> & Partial<Pick<Guest, 'phone' | 'group_name' | 'plus_ones' | 'seat_number' | 'food_quota' | 'drink_quota' | 'cake_quota'>>
): Promise<Guest> {
  const { data, error } = await supabase
    .from('guests')
    .insert({
      event_id: guest.event_id,
      name: guest.name,
      phone: guest.phone || null,
      group_name: guest.group_name || null,
      plus_ones: guest.plus_ones || 0,
      seat_number: guest.seat_number || null,
      food_quota: guest.food_quota ?? 1,
      drink_quota: guest.drink_quota ?? 1,
      cake_quota: guest.cake_quota ?? 1,
    })
    .select()
    .single();
  if (error) throw error;
  return data as Guest;
}

export async function updateGuest(
  guestId: string,
  updates: Partial<Pick<Guest, 'name' | 'phone' | 'group_name' | 'plus_ones' | 'seat_number' | 'food_quota' | 'drink_quota' | 'cake_quota' | 'status' | 'notes' | 'is_godparent' | 'godparent_photo_url'>>
): Promise<Guest> {
  const { data, error } = await supabase
    .from('guests')
    .update(updates)
    .eq('id', guestId)
    .select()
    .single();
  if (error) throw error;
  return data as Guest;
}

export async function importGuestsFromCSV(csvText: string, eventId: string): Promise<Guest[]> {
  const lines = csvText.trim().split('\n');
  const header = lines[0].toLowerCase().split(',').map(h => h.trim());

  const col = (names: string[]) => names.map(n => header.indexOf(n)).find(i => i >= 0) ?? -1;

  const nameIdx      = col(['name', 'nombre']);
  const phoneIdx     = col(['phone', 'telefono', 'teléfono']);
  const groupIdx     = col(['group', 'group_name', 'grupo']);
  const plusOnesIdx  = col(['plus_ones', 'plusones', 'plus ones', 'acompanantes', 'acompañantes']);
  const seatIdx      = col(['seat', 'seat_number', 'silla', 'asiento']);
  const foodIdx      = col(['food_quota', 'food', 'comida']);
  const drinkIdx     = col(['drink_quota', 'drink', 'bebida']);
  const cakeIdx      = col(['cake_quota', 'cake', 'pastel']);

  if (nameIdx === -1) throw new Error('CSV must have a "name" column');

  const guests = lines.slice(1).filter(line => line.trim()).map(line => {
    const cols = line.split(',').map(c => c.trim());
    return {
      event_id: eventId,
      name: cols[nameIdx],
      phone: phoneIdx >= 0 ? cols[phoneIdx] || null : null,
      group_name: groupIdx >= 0 ? cols[groupIdx] || null : null,
      plus_ones: plusOnesIdx >= 0 ? parseInt(cols[plusOnesIdx]) || 0 : 0,
      seat_number: seatIdx >= 0 ? cols[seatIdx] || null : null,
      food_quota: foodIdx >= 0 ? parseInt(cols[foodIdx]) || 1 : 1,
      drink_quota: drinkIdx >= 0 ? parseInt(cols[drinkIdx]) || 1 : 1,
      cake_quota: cakeIdx >= 0 ? parseInt(cols[cakeIdx]) || 1 : 1,
    };
  });

  const { data, error } = await supabase.from('guests').insert(guests).select();
  if (error) throw error;
  return (data || []) as Guest[];
}

export async function updateGuestCheckIn(guestId: string): Promise<void> {
  const { error } = await supabase
    .from('guests')
    .update({ checked_in_at: new Date().toISOString(), status: 'attended' })
    .eq('id', guestId);
  if (error) throw error;
}

export async function confirmRsvp(token: string, confirmed: boolean): Promise<void> {
  const { error } = await supabase
    .from('guests')
    .update({
      rsvp_confirmed: confirmed,
      rsvp_confirmed_at: new Date().toISOString(),
      status: confirmed ? 'confirmed' : 'declined',
    })
    .eq('token', token);
  if (error) throw error;
}

export async function deleteGuest(guestId: string): Promise<void> {
  const { error } = await supabase.from('guests').delete().eq('id', guestId);
  if (error) throw error;
}

/**
 * Recalculate food/drink/cake quotas for all guests with no redeemed items.
 * Formula: quota = (plus_ones + 1) * per_person
 * Returns the number of guests updated.
 */
export async function batchRecalculateQuotas(
  eventId: string,
  foodPerPerson: number,
  drinkPerPerson: number,
  cakePerPerson: number
): Promise<number> {
  const { data, error } = await supabase
    .from('guests')
    .select('id, plus_ones, redemptions(type, redeemed)')
    .eq('event_id', eventId);

  if (error) throw error;

  const guests = (data || []) as Array<{
    id: string;
    plus_ones: number;
    redemptions: Array<{ type: string; redeemed: boolean }>;
  }>;

  const eligible = guests.filter(g => !g.redemptions?.some(r => r.redeemed));

  let count = 0;
  for (const g of eligible) {
    const total = g.plus_ones + 1;
    const { error: upErr } = await supabase
      .from('guests')
      .update({
        food_quota: total * foodPerPerson,
        drink_quota: total * drinkPerPerson,
        cake_quota: total * cakePerPerson,
      })
      .eq('id', g.id);
    if (upErr) throw upErr;
    count++;
  }

  return count;
}

export async function fetchActivity(eventId: string): Promise<import('../types').ActivityItem[]> {
  const { data, error } = await supabase
    .from('guests')
    .select('id, name, group_name, status, rsvp_confirmed, rsvp_confirmed_at, checked_in_at')
    .eq('event_id', eventId)
    .or('rsvp_confirmed_at.not.is.null,checked_in_at.not.is.null')
    .order('rsvp_confirmed_at', { ascending: false, nullsFirst: false });

  if (error) throw error;

  const items: import('../types').ActivityItem[] = [];
  for (const g of (data || []) as Array<{
    id: string; name: string; group_name: string | null;
    status: string; rsvp_confirmed: boolean; rsvp_confirmed_at: string | null; checked_in_at: string | null;
  }>) {
    if (g.checked_in_at) {
      items.push({ id: `ci-${g.id}`, type: 'checked_in', guestName: g.name, groupName: g.group_name, timestamp: g.checked_in_at });
    }
    if (g.rsvp_confirmed_at) {
      const type = g.rsvp_confirmed ? 'rsvp_confirmed' : 'rsvp_declined';
      items.push({ id: `rsvp-${g.id}`, type, guestName: g.name, groupName: g.group_name, timestamp: g.rsvp_confirmed_at });
    }
  }
  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items;
}
