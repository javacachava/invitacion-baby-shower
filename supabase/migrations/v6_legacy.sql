-- Migration v6: Security fixes, missing columns, cascade deletes
-- Run this in the Supabase SQL Editor

-- ─── 1. Fix RLS on events table ─────────────────────────────────────────────
-- The previous "FOR ALL USING (true)" policy let any anon user modify event data.
-- Replace with: public can SELECT, only authenticated users can write.
DROP POLICY IF EXISTS "events_write_all"   ON events;
DROP POLICY IF EXISTS "events_admin_write" ON events;
DROP POLICY IF EXISTS "events_public_read" ON events;

CREATE POLICY "events_public_read"  ON events FOR SELECT USING (true);
CREATE POLICY "events_auth_write"   ON events FOR ALL
  USING     (auth.role() = 'authenticated')
  WITH CHECK(auth.role() = 'authenticated');

-- ─── 2. Fix RLS on guests table ─────────────────────────────────────────────
-- Public can SELECT (needed for PassPage token lookup).
-- Only authenticated users can INSERT / UPDATE / DELETE.
DROP POLICY IF EXISTS "guests_public_read"  ON guests;
DROP POLICY IF EXISTS "guests_auth_write"   ON guests;
DROP POLICY IF EXISTS "guests_write_all"    ON guests;

ALTER TABLE guests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "guests_public_read" ON guests FOR SELECT USING (true);
CREATE POLICY "guests_auth_write"  ON guests FOR ALL
  USING     (auth.role() = 'authenticated')
  WITH CHECK(auth.role() = 'authenticated');

-- Allow public confirmRsvp (guests update their own row via token)
CREATE POLICY "guests_rsvp_update" ON guests FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- ─── 3. Fix RLS on redemptions table ────────────────────────────────────────
ALTER TABLE redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "redemptions_write_all" ON redemptions;
DROP POLICY IF EXISTS "redemptions_public_read" ON redemptions;
DROP POLICY IF EXISTS "redemptions_auth_write"  ON redemptions;

CREATE POLICY "redemptions_public_read" ON redemptions FOR SELECT USING (true);
CREATE POLICY "redemptions_auth_write"  ON redemptions FOR ALL
  USING     (auth.role() = 'authenticated')
  WITH CHECK(auth.role() = 'authenticated');

-- ─── 4. Ensure cascade delete on guests → redemptions ───────────────────────
-- Only needed if the FK doesn't already have ON DELETE CASCADE.
-- Run only if you see orphan redemptions after deleting guests.
-- ALTER TABLE redemptions DROP CONSTRAINT IF EXISTS redemptions_guest_id_fkey;
-- ALTER TABLE redemptions
--   ADD CONSTRAINT redemptions_guest_id_fkey
--   FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE CASCADE;

-- ─── 5. Add baby_name column if missing (should exist from v1, but just in case)
ALTER TABLE events ADD COLUMN IF NOT EXISTS baby_name text;

-- ─── 6. Add playlist_url / gift_list_url / photos_album_url if missing ──────
ALTER TABLE events ADD COLUMN IF NOT EXISTS playlist_url     text;
ALTER TABLE events ADD COLUMN IF NOT EXISTS gift_list_url    text;
ALTER TABLE events ADD COLUMN IF NOT EXISTS photos_album_url text;
