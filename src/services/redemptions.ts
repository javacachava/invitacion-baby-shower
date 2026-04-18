import { supabase } from '../lib/supabase';
import type { Redemption, RedemptionType, DashboardStats, RedemptionDelivery } from '../types';

function isMissingDeliveryTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || '');
  return (
    message.includes('redemption_deliveries')
    && (message.includes('does not exist') || message.includes('not found'))
  );
}

/**
 * Map Postgres RPC errors to Spanish UI-friendly messages.
 * The atomic redeem_item function uses MESSAGE overrides for business
 * rules (declined/pending/quota) and ERRCODE for mechanical faults.
 */
function translateRedeemError(error: { code?: string; message: string }): Error {
  const msg = error.message || '';
  if (/declined_guest|aún no|declin[óo]/i.test(msg))     return new Error(msg);
  if (/rsvp_pending/i.test(msg))                          return new Error(msg);
  if (/quota_exceeded|Cuota excedida/i.test(msg))         return new Error(msg);
  if (/guest_not_found/i.test(msg))                       return new Error('Invitado no encontrado.');
  if (/forbidden/i.test(msg))                             return new Error('No autorizado.');
  if (/invalid_type/i.test(msg))                          return new Error('Tipo de canje inválido.');
  return new Error(msg);
}

export async function fetchRedemptions(guestId: string): Promise<Redemption[]> {
  const { data, error } = await supabase
    .from('redemptions')
    .select('*')
    .eq('guest_id', guestId);
  if (error) throw error;
  return (data || []) as Redemption[];
}

/**
 * SEC-005: Atomic redemption via SECURITY DEFINER RPC with row-level
 * locking (FOR UPDATE SKIP LOCKED). Replaces the previous client-side
 * read-then-update sequence that was vulnerable to TOCTOU races.
 */
export async function redeemItem(
  guestId: string,
  type: RedemptionType,
  adminId: string,
  quantity = 1
): Promise<Redemption> {
  const { data, error } = await supabase.rpc('redeem_item', {
    p_guest_id: guestId,
    p_type: type,
    p_admin: adminId,
    p_quantity: quantity,
  });
  if (error) throw translateRedeemError(error);
  return data as Redemption;
}

/**
 * Undo the last redemption of a given type for a guest.
 * Delegates to unredeem_item RPC for the same authorization path as
 * redeemItem (admin-only via is_admin()).
 */
export async function unredeemItem(guestId: string, type: RedemptionType): Promise<void> {
  const { error } = await supabase.rpc('unredeem_item', {
    p_guest_id: guestId,
    p_type: type,
  });
  if (error) {
    if (/no_redemption_to_undo/i.test(error.message)) {
      throw new Error('No hay canje para deshacer.');
    }
    if (/forbidden/i.test(error.message)) throw new Error('No autorizado.');
    throw error;
  }
}

export async function addDelivery(
  guestId: string,
  type: Exclude<RedemptionType, 'check_in'>,
  quantity: number,
  adminId: string,
  notes?: string
): Promise<RedemptionDelivery> {
  const { data, error } = await supabase
    .from('redemption_deliveries')
    .insert({ guest_id: guestId, type, quantity, delivered_by: adminId, notes: notes || null })
    .select()
    .single();
  if (error) throw error;
  return data as RedemptionDelivery;
}

export async function getRedemptionStats(eventId: string): Promise<DashboardStats> {
  let guests: unknown[] = [];

  const enhancedQuery = await supabase
    .from('guests')
    .select('*, redemptions(*), redemption_deliveries(type, quantity)')
    .eq('event_id', eventId);

  if (enhancedQuery.error) {
    if (!isMissingDeliveryTableError(enhancedQuery.error)) throw enhancedQuery.error;
    const legacyQuery = await supabase.from('guests').select('*, redemptions(*)').eq('event_id', eventId);
    if (legacyQuery.error) throw legacyQuery.error;
    guests = legacyQuery.data || [];
  } else {
    guests = enhancedQuery.data || [];
  }

  const guestList = guests as Array<{
    status: string;
    rsvp_confirmed: boolean;
    seat_number: string | null;
    plus_ones: number;
    redemptions?: Redemption[];
    redemption_deliveries?: Array<Pick<RedemptionDelivery, 'type' | 'quantity'>>;
  }>;

  const totalPersonas = guestList.reduce((sum, g) => sum + 1 + (g.plus_ones || 0), 0);

  const stats: DashboardStats = {
    totalGuests: totalPersonas, confirmedRsvp: 0, declinedRsvp: 0, pendingRsvp: 0,
    checkedIn: 0, seatsAssigned: 0,
    foodDelivered: 0, drinksDelivered: 0, cakeDelivered: 0,
    foodTotalQuantity: 0, drinkTotalQuantity: 0, cakeTotalQuantity: 0,
  };

  for (const guest of guestList) {
    const personas = 1 + (guest.plus_ones || 0);
    if (guest.rsvp_confirmed) stats.confirmedRsvp += personas;
    if (guest.status === 'declined') stats.declinedRsvp += personas;
    if (guest.status === 'invited')  stats.pendingRsvp += personas;
    if (guest.seat_number)           stats.seatsAssigned++;
    const redemptions = (guest as { redemptions: Redemption[] }).redemptions || [];
    for (const r of redemptions) {
      if (!r.redeemed) continue;
      switch (r.type) {
        case 'check_in': stats.checkedIn++; break;
        case 'food':  stats.foodDelivered++;  break;
        case 'drink': stats.drinksDelivered++; break;
        case 'cake':  stats.cakeDelivered++;  break;
      }
    }
    const deliveries = guest.redemption_deliveries || [];
    for (const d of deliveries) {
      switch (d.type) {
        case 'food':  stats.foodTotalQuantity  += d.quantity; break;
        case 'drink': stats.drinkTotalQuantity += d.quantity; break;
        case 'cake':  stats.cakeTotalQuantity  += d.quantity; break;
      }
    }
  }

  if (stats.foodTotalQuantity === 0)  stats.foodTotalQuantity  = stats.foodDelivered;
  if (stats.drinkTotalQuantity === 0) stats.drinkTotalQuantity = stats.drinksDelivered;
  if (stats.cakeTotalQuantity === 0)  stats.cakeTotalQuantity  = stats.cakeDelivered;

  return stats;
}
