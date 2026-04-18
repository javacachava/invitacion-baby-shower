import Papa from 'papaparse';
import { supabase } from '../lib/supabase';
import type { Guest, GuestWithRedemptions } from '../types';

/**
 * SEC-001: Public fetch now goes through the `fetch_guest_by_token` RPC.
 * The RPC strips `phone` from the payload and the `guests` table no longer
 * has a public SELECT policy, so token enumeration via REST is blocked.
 */
export async function fetchGuestByToken(token: string): Promise<GuestWithRedemptions> {
  const { data, error } = await supabase.rpc('fetch_guest_by_token', { p_token: token });
  if (error) {
    // Surface a friendlier message for the common "not found" case.
    if (error.code === 'P0002' || /not_found/i.test(error.message)) {
      throw new Error('Invitación no encontrada.');
    }
    throw error;
  }
  if (!data) throw new Error('Invitación no encontrada.');
  return data as GuestWithRedemptions;
}

export async function fetchAllGuests(eventId: string): Promise<GuestWithRedemptions[]> {
  // Admin-only path — RLS enforces `is_admin()` server-side.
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

/**
 * SEC-010: CSV parsing via Papa Parse.
 * Handles quoted fields with embedded commas, escaped quotes, CRLF line
 * endings, BOM — the naive split-by-comma parser corrupted any row that
 * contained a name like "García, Juan".
 *
 * Column aliases keep the original UX (works with Spanish or English
 * headers). Rows with no name are skipped; parsing errors surface as
 * an Error the admin UI already handles.
 */
export async function importGuestsFromCSV(csvText: string, eventId: string): Promise<Guest[]> {
  type CsvRow = Record<string, string | undefined>;

  const result = Papa.parse<CsvRow>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: h => h.trim().toLowerCase(),
    dynamicTyping: false,
  });

  if (result.errors.length > 0) {
    const first = result.errors[0];
    throw new Error(`CSV inválido (fila ${first.row ?? '?'}): ${first.message}`);
  }

  const pick = (row: CsvRow, keys: string[]): string | undefined => {
    for (const k of keys) {
      const v = row[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    }
    return undefined;
  };

  const rows = result.data as CsvRow[];
  if (rows.length === 0) throw new Error('El CSV no tiene filas.');

  // Verify required column exists on at least one row.
  const sample = rows[0];
  if (pick(sample, ['name', 'nombre']) === undefined && Object.keys(sample).length > 0) {
    const hasNameCol = ['name', 'nombre'].some(k => k in sample);
    if (!hasNameCol) throw new Error('El CSV debe tener una columna "name" o "nombre".');
  }

  const guests = rows
    .map(row => {
      const name = pick(row, ['name', 'nombre']);
      if (!name) return null;
      const parseIntOr = (val: string | undefined, fallback: number) => {
        const n = val !== undefined ? parseInt(val, 10) : NaN;
        return Number.isFinite(n) ? n : fallback;
      };
      return {
        event_id: eventId,
        name,
        phone: pick(row, ['phone', 'telefono', 'teléfono']) || null,
        group_name: pick(row, ['group', 'group_name', 'grupo']) || null,
        plus_ones: parseIntOr(pick(row, ['plus_ones', 'plusones', 'plus ones', 'acompanantes', 'acompañantes']), 0),
        seat_number: pick(row, ['seat', 'seat_number', 'silla', 'asiento']) || null,
        food_quota:  parseIntOr(pick(row, ['food_quota', 'food', 'comida']), 1),
        drink_quota: parseIntOr(pick(row, ['drink_quota', 'drink', 'bebida']), 1),
        cake_quota:  parseIntOr(pick(row, ['cake_quota', 'cake', 'pastel']), 1),
      };
    })
    .filter((g): g is NonNullable<typeof g> => g !== null);

  if (guests.length === 0) throw new Error('El CSV no tiene filas válidas con nombre.');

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
  const { error } = await supabase.rpc('rsvp_by_token', {
    p_token: token,
    p_confirmed: confirmed,
  });
  if (error) {
    // Surface throttle / invalid-token messages in Spanish for the UI.
    if (/rate_limited/i.test(error.message)) {
      throw new Error('Demasiados intentos. Espera un minuto e inténtalo de nuevo.');
    }
    if (/invalid_token|not_found/i.test(error.message)) {
      throw new Error('Invitación no encontrada.');
    }
    throw error;
  }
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
  const { data, error } = await supabase.rpc('recalc_quotas', {
    p_event_id: eventId,
    p_food_per_person: foodPerPerson,
    p_drink_per_person: drinkPerPerson,
    p_cake_per_person: cakePerPerson,
  });
  if (error) throw error;
  return (data as number) ?? 0;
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
