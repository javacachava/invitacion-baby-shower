import { supabase } from '../lib/supabase';
import type { Redemption, RedemptionType, DashboardStats, RedemptionDelivery } from '../types';

function isMissingDeliveryTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || '');
  return (
    message.includes('redemption_deliveries')
    && (message.includes('does not exist') || message.includes('not found'))
  );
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
 * Redeem an item for a guest with quota validation.
 * Throws descriptive errors for: already redeemed, quota exceeded, RSVP declined.
 */
export async function redeemItem(
  guestId: string,
  type: RedemptionType,
  adminId: string,
  quantity = 1
): Promise<Redemption> {
  // 1. Fetch guest to validate quota and RSVP
  const { data: guestData, error: guestError } = await supabase
    .from('guests')
    .select('name, status, rsvp_confirmed, food_quota, drink_quota, cake_quota')
    .eq('id', guestId)
    .single();

  if (guestError) throw guestError;
  const guest = guestData as {
    name: string; status: string; rsvp_confirmed: boolean;
    food_quota: number; drink_quota: number; cake_quota: number;
  };

  // 2. Block declined / uninvited guests from check-in
  if (type === 'check_in' && guest.status === 'declined') {
    throw new Error(`${guest.name} declinó la invitación y no puede hacer check-in.`);
  }
  if (type === 'check_in' && guest.status === 'invited') {
    throw new Error(`${guest.name} aún no ha confirmado su asistencia (RSVP pendiente). Pídele que confirme antes de hacer check-in.`);
  }

  // 3. Get existing redemptions for quota check
  const { data: existingRedemptions, error: rdError } = await supabase
    .from('redemptions')
    .select('*')
    .eq('guest_id', guestId)
    .eq('type', type);

  if (rdError) throw rdError;
  const existing = (existingRedemptions || []) as Redemption[];
  const redeemedCount = existing.filter(r => r.redeemed).length;

  // 4. Get quota for this type
  const quotaMap: Record<RedemptionType, number> = {
    check_in: 1,
    food: guest.food_quota,
    drink: guest.drink_quota,
    cake: guest.cake_quota,
  };
  const quota = quotaMap[type];

  if (redeemedCount >= quota) {
    const typeLabels: Record<RedemptionType, string> = {
      check_in: 'Check-in',
      food: 'Comida',
      drink: 'Bebida',
      cake: 'Pastel',
    };
    throw new Error(`${typeLabels[type]} ya canjeado (${redeemedCount}/${quota}). No quedan cupos disponibles.`);
  }

  // 5. Log delivery for consumables
  if (type !== 'check_in') {
    try {
      await addDelivery(guestId, type, quantity, adminId);
    } catch (deliveryError) {
      if (!isMissingDeliveryTableError(deliveryError)) throw deliveryError;
    }
  }

  // 6. Find the first unredeemed row of this type and mark it redeemed
  const unredeemedRow = existing.find(r => !r.redeemed);

  let result: Redemption;

  if (unredeemedRow) {
    const { data, error } = await supabase
      .from('redemptions')
      .update({ redeemed: true, redeemed_at: new Date().toISOString(), redeemed_by: adminId })
      .eq('id', unredeemedRow.id)
      .select()
      .single();
    if (error) throw error;
    result = data as Redemption;
  } else {
    // Insert new redemption row if none exists (shouldn't happen in normal flow but defensive)
    const { data, error } = await supabase
      .from('redemptions')
      .insert({ guest_id: guestId, type, redeemed: true, redeemed_at: new Date().toISOString(), redeemed_by: adminId })
      .select()
      .single();
    if (error) throw error;
    result = data as Redemption;
  }

  // 7. Update guest status for check_in
  if (type === 'check_in') {
    await supabase
      .from('guests')
      .update({ checked_in_at: new Date().toISOString(), status: 'attended' })
      .eq('id', guestId);
  }

  return result;
}

/**
 * Undo the last redemption of a given type for a guest.
 */
export async function unredeemItem(guestId: string, type: RedemptionType): Promise<void> {
  const { data, error } = await supabase
    .from('redemptions')
    .select('id')
    .eq('guest_id', guestId)
    .eq('type', type)
    .eq('redeemed', true)
    .order('redeemed_at', { ascending: false })
    .limit(1)
    .single();
  if (error) throw new Error('No hay canje para deshacer.');

  const { error: upErr } = await supabase
    .from('redemptions')
    .update({ redeemed: false, redeemed_at: null, redeemed_by: null })
    .eq('id', (data as { id: string }).id);
  if (upErr) throw upErr;

  if (type === 'check_in') {
    await supabase
      .from('guests')
      .update({ checked_in_at: null, status: 'confirmed' })
      .eq('id', guestId);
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

  // totalGuests = sum of all people (guest + acompañantes)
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

  // Fall back to redemption counts if no delivery records exist
  if (stats.foodTotalQuantity === 0)  stats.foodTotalQuantity  = stats.foodDelivered;
  if (stats.drinkTotalQuantity === 0) stats.drinkTotalQuantity = stats.drinksDelivered;
  if (stats.cakeTotalQuantity === 0)  stats.cakeTotalQuantity  = stats.cakeDelivered;

  return stats;
}
