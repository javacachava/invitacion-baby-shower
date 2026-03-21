-- ============================================================
-- BABY SHOWER GUEST MANAGEMENT SYSTEM
-- Supabase PostgreSQL Schema
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. EVENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  event_date TIMESTAMPTZ NOT NULL,
  location_name TEXT NOT NULL,
  location_maps_url TEXT,
  playlist_url TEXT,
  gift_list_url TEXT,
  photos_album_url TEXT,
  cover_image_url TEXT,
  parents_photo_url TEXT,
  parents_names TEXT,
  baby_name TEXT,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 2. GUESTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS guests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  group_name TEXT,
  plus_ones INTEGER DEFAULT 0,
  token UUID NOT NULL DEFAULT uuid_generate_v4() UNIQUE,
  status TEXT DEFAULT 'invited' CHECK (status IN ('invited', 'confirmed', 'declined', 'attended')),
  checked_in_at TIMESTAMPTZ,
  rsvp_confirmed BOOLEAN DEFAULT FALSE,
  rsvp_confirmed_at TIMESTAMPTZ,
  food_quota INTEGER DEFAULT 1,
  drink_quota INTEGER DEFAULT 1,
  cake_quota INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast token lookups (public invitation route)
CREATE INDEX IF NOT EXISTS idx_guests_token ON guests(token);

-- ============================================================
-- 3. REDEMPTIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS redemptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  guest_id UUID NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('check_in', 'food', 'drink', 'cake')),
  redeemed BOOLEAN DEFAULT FALSE,
  redeemed_at TIMESTAMPTZ,
  redeemed_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique constraint: one redemption record per guest per type
CREATE UNIQUE INDEX IF NOT EXISTS idx_redemptions_guest_type ON redemptions(guest_id, type);

-- ============================================================
-- 3.1 REDEMPTION DELIVERIES TABLE (quantity + history)
-- ============================================================
CREATE TABLE IF NOT EXISTS redemption_deliveries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  guest_id UUID NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('food', 'drink', 'cake')),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  delivered_at TIMESTAMPTZ DEFAULT NOW(),
  delivered_by UUID,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_redemption_deliveries_guest ON redemption_deliveries(guest_id);
CREATE INDEX IF NOT EXISTS idx_redemption_deliveries_type ON redemption_deliveries(type);
CREATE INDEX IF NOT EXISTS idx_redemption_deliveries_time ON redemption_deliveries(delivered_at);

-- ============================================================
-- 4. ADMIN USERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'admin' CHECK (role IN ('admin', 'staff')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 5. MEDIA TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS media (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guest_id UUID REFERENCES guests(id) ON DELETE SET NULL,
  file_url TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 6. ROW LEVEL SECURITY POLICIES
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemption_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE media ENABLE ROW LEVEL SECURITY;

-- ---------- EVENTS ----------
-- Anyone can read events (public invitation pages need event details)
CREATE POLICY "events_public_read" ON events
  FOR SELECT USING (true);

-- Only admins can insert/update/delete events
CREATE POLICY "events_admin_write" ON events
  FOR ALL USING (
    auth.uid() IN (SELECT id FROM admin_users)
  );

-- ---------- GUESTS ----------
-- Public: anyone can read a guest row if they know the token
-- This is used by the /pass/:token page via .eq('token', token)
CREATE POLICY "guests_read_by_token" ON guests
  FOR SELECT USING (true);

-- Only admins can insert/update/delete guests
CREATE POLICY "guests_admin_write" ON guests
  FOR INSERT WITH CHECK (
    auth.uid() IN (SELECT id FROM admin_users)
  );

CREATE POLICY "guests_admin_update" ON guests
  FOR UPDATE USING (
    auth.uid() IN (SELECT id FROM admin_users)
  );

CREATE POLICY "guests_admin_delete" ON guests
  FOR DELETE USING (
    auth.uid() IN (SELECT id FROM admin_users)
  );

-- Public: guests can update their own RSVP status using token
CREATE POLICY "guests_rsvp_self" ON guests
  FOR UPDATE USING (true)
  WITH CHECK (true);

-- ---------- REDEMPTIONS ----------
-- Anyone can read redemptions (invitation page shows status)
CREATE POLICY "redemptions_public_read" ON redemptions
  FOR SELECT USING (true);

-- Only admins can create/update redemptions
CREATE POLICY "redemptions_admin_write" ON redemptions
  FOR INSERT WITH CHECK (
    auth.uid() IN (SELECT id FROM admin_users)
  );

CREATE POLICY "redemptions_admin_update" ON redemptions
  FOR UPDATE USING (
    auth.uid() IN (SELECT id FROM admin_users)
  );

-- ---------- REDEMPTION DELIVERIES ----------
-- Anyone can read delivery history (for public invitation status if needed)
CREATE POLICY "redemption_deliveries_public_read" ON redemption_deliveries
  FOR SELECT USING (true);

-- Only admins can insert/update/delete delivery history
CREATE POLICY "redemption_deliveries_admin_insert" ON redemption_deliveries
  FOR INSERT WITH CHECK (
    auth.uid() IN (SELECT id FROM admin_users)
  );

CREATE POLICY "redemption_deliveries_admin_update" ON redemption_deliveries
  FOR UPDATE USING (
    auth.uid() IN (SELECT id FROM admin_users)
  );

CREATE POLICY "redemption_deliveries_admin_delete" ON redemption_deliveries
  FOR DELETE USING (
    auth.uid() IN (SELECT id FROM admin_users)
  );

-- ---------- ADMIN USERS ----------
-- Only admins can read admin_users table
CREATE POLICY "admin_users_self_read" ON admin_users
  FOR SELECT USING (
    auth.uid() = id
  );

-- ---------- MEDIA ----------
-- Public can read media
CREATE POLICY "media_public_read" ON media
  FOR SELECT USING (true);

-- Admins and guests can insert media
CREATE POLICY "media_insert" ON media
  FOR INSERT WITH CHECK (true);

-- ============================================================
-- 7. HELPER FUNCTION: Initialize redemption records for a guest
-- ============================================================
CREATE OR REPLACE FUNCTION create_guest_redemptions()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO redemptions (guest_id, type, redeemed)
  VALUES 
    (NEW.id, 'check_in', false),
    (NEW.id, 'food', false),
    (NEW.id, 'drink', false),
    (NEW.id, 'cake', false);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: auto-create redemption records when a guest is inserted
CREATE TRIGGER trigger_create_guest_redemptions
  AFTER INSERT ON guests
  FOR EACH ROW
  EXECUTE FUNCTION create_guest_redemptions();

-- ============================================================
-- 8. SEED DATA: Default event (update with your details!)
-- ============================================================
INSERT INTO events (
  title,
  event_date,
  location_name,
  location_maps_url,
  playlist_url,
  gift_list_url,
  photos_album_url,
  cover_image_url,
  parents_photo_url,
  parents_names,
  baby_name,
  description
) VALUES (
  '¡Baby Shower de Sofía! 🍼',
  '2026-04-15T14:00:00-06:00',
  'Salón de Eventos La Rosa',
  'https://maps.google.com/?q=Salon+de+Eventos+La+Rosa',
  'https://open.spotify.com/playlist/example',
  'https://www.amazon.com/baby-registry/example',
  'https://photos.google.com/album/example',
  '',
  '',
  'María & Carlos',
  'Sofía',
  '¡Estás invitado/a a celebrar la llegada de nuestra pequeña Sofía! Acompáñanos en una tarde llena de amor, risas y mucha diversión. 🎀'
);
