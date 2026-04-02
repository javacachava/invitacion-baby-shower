// TypeScript type definitions for the Baby Shower app

export interface Event {
  id: string;
  title: string;
  event_date: string;
  location_name: string;
  location_maps_url: string | null;
  playlist_url: string | null;
  gift_list_url: string | null;
  photos_album_url: string | null;
  cover_image_url: string | null;
  parents_photo_url: string | null;
  parents_names: string | null;
  baby_name: string | null;
  description: string | null;
  food_per_person?: number;
  drink_per_person?: number;
  cake_per_person?: number;
  created_at: string;
  // Extended fields (migration v5)
  dress_code?: string | null;
  dress_code_detail?: string | null;
  parents_message?: string | null;
  parents_photo_2_url?: string | null;
  gallery_photos?: string[] | null;
  color_primary?: string | null;
  color_secondary?: string | null;
  color_background?: string | null;
  color_accent?: string | null;
  color_text?: string | null;
  admin_color_accent?: string | null;
  total_seats?: number | null;
  seat_prefix?: string | null;
  welcome_enabled?: boolean | null;
  welcome_harmony_msg?: string | null;
  welcome_games_msg?: string | null;
  welcome_custom_sections?: Array<{ title: string; text: string; icon?: string }> | null;
  whatsapp_number?: string | null;
  whatsapp_message?: string | null;
  show_playlist?: boolean | null;
  show_gallery?: boolean | null;
  show_gift_list?: boolean | null;
}

export interface Guest {
  id: string;
  event_id: string;
  name: string;
  phone: string | null;
  group_name: string | null;
  plus_ones: number;
  token: string;
  status: 'invited' | 'confirmed' | 'declined' | 'attended';
  checked_in_at: string | null;
  rsvp_confirmed: boolean;
  rsvp_confirmed_at: string | null;
  food_quota: number;
  drink_quota: number;
  cake_quota: number;
  seat_number: string | null;
  notes: string | null;
  is_godparent: boolean;
  godparent_photo_url: string | null;
  created_at: string;
}

export type RedemptionType = 'check_in' | 'food' | 'drink' | 'cake';

export interface Redemption {
  id: string;
  guest_id: string;
  type: RedemptionType;
  redeemed: boolean;
  redeemed_at: string | null;
  redeemed_by: string | null;
  created_at: string;
}

export interface RedemptionDelivery {
  id: string;
  guest_id: string;
  type: Exclude<RedemptionType, 'check_in'>;
  quantity: number;
  delivered_at: string;
  delivered_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  role: 'admin' | 'staff';
  created_at: string;
}

export interface Media {
  id: string;
  event_id: string;
  guest_id: string | null;
  file_url: string;
  uploaded_at: string;
}

export interface GuestWithRedemptions extends Guest {
  redemptions: Redemption[];
}

export interface DashboardStats {
  totalGuests: number;
  confirmedRsvp: number;
  declinedRsvp: number;
  pendingRsvp: number;
  checkedIn: number;
  seatsAssigned: number;
  foodDelivered: number;
  drinksDelivered: number;
  cakeDelivered: number;
  foodTotalQuantity: number;
  drinkTotalQuantity: number;
  cakeTotalQuantity: number;
}

export interface ActivityItem {
  id: string;
  type: 'rsvp_confirmed' | 'rsvp_declined' | 'checked_in';
  guestName: string;
  groupName: string | null;
  timestamp: string;
}
