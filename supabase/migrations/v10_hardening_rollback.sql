-- ============================================================
-- Rollback for v10_hardening.sql
-- ============================================================
-- Restores the v8 policy set so public SELECT on guests works again.
-- ONLY run this if v10 breaks production (e.g. admin RPCs missing).
-- The app will still function with v8's RLS; only the hardening is lost.
-- ============================================================

BEGIN;

-- Drop v10 RPCs (functions that did not exist before v10).
-- is_admin() is dropped LAST because RLS policies reference it;
-- Postgres refuses DROP FUNCTION while dependents exist.
DROP FUNCTION IF EXISTS public.redeem_item(UUID, TEXT, UUID, INT);
DROP FUNCTION IF EXISTS public.unredeem_item(UUID, TEXT);
DROP FUNCTION IF EXISTS public.fetch_guest_by_token(UUID);
DROP FUNCTION IF EXISTS public.prune_rsvp_attempts();
-- is_admin() drop moved below, after policies referencing it are gone.

-- Restore v8 version of recalc_quotas (weaker authenticated check)
CREATE OR REPLACE FUNCTION public.recalc_quotas(
  p_event_id         UUID,
  p_food_per_person  INT,
  p_drink_per_person INT,
  p_cake_per_person  INT
)
RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_count INT;
BEGIN
  IF auth.role() <> 'authenticated' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  WITH eligible AS (
    SELECT g.id, g.plus_ones FROM guests g
     WHERE g.event_id = p_event_id
       AND NOT EXISTS (SELECT 1 FROM redemptions r WHERE r.guest_id = g.id AND r.redeemed = true)
  )
  UPDATE guests
     SET food_quota  = (eligible.plus_ones + 1) * p_food_per_person,
         drink_quota = (eligible.plus_ones + 1) * p_drink_per_person,
         cake_quota  = (eligible.plus_ones + 1) * p_cake_per_person
    FROM eligible WHERE guests.id = eligible.id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END; $$;

-- Restore v8 rsvp_by_token (no throttle, no audit)
CREATE OR REPLACE FUNCTION public.rsvp_by_token(p_token UUID, p_confirmed BOOLEAN)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_rows INT;
BEGIN
  UPDATE guests
     SET rsvp_confirmed    = p_confirmed,
         rsvp_confirmed_at = NOW(),
         status            = CASE WHEN p_confirmed THEN 'confirmed' ELSE 'declined' END
   WHERE token = p_token;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN RAISE EXCEPTION 'Invalid token' USING ERRCODE = 'P0002'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.rsvp_by_token(UUID, BOOLEAN) FROM public;
GRANT EXECUTE ON FUNCTION public.rsvp_by_token(UUID, BOOLEAN) TO anon, authenticated;

-- Drop v10 policies, restore v8 permissive policies
DROP POLICY IF EXISTS "guests_admin_select"  ON guests;
DROP POLICY IF EXISTS "guests_admin_insert"  ON guests;
DROP POLICY IF EXISTS "guests_admin_update"  ON guests;
DROP POLICY IF EXISTS "guests_admin_delete"  ON guests;
DROP POLICY IF EXISTS "events_admin_write"   ON events;
DROP POLICY IF EXISTS "redemptions_admin_select" ON redemptions;
DROP POLICY IF EXISTS "redemptions_admin_insert" ON redemptions;
DROP POLICY IF EXISTS "redemptions_admin_update" ON redemptions;
DROP POLICY IF EXISTS "redemptions_admin_delete" ON redemptions;
DROP POLICY IF EXISTS "rd_admin_select"      ON redemption_deliveries;
DROP POLICY IF EXISTS "rd_admin_insert"      ON redemption_deliveries;
DROP POLICY IF EXISTS "rd_admin_update"      ON redemption_deliveries;
DROP POLICY IF EXISTS "rd_admin_delete"      ON redemption_deliveries;

CREATE POLICY "guests_public_read" ON guests FOR SELECT USING (true);
CREATE POLICY "guests_auth_write"  ON guests FOR ALL
  USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "events_auth_write" ON events FOR ALL
  USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "redemptions_public_read" ON redemptions FOR SELECT USING (true);
CREATE POLICY "redemptions_auth_write"  ON redemptions FOR ALL
  USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "redemption_deliveries_public_read" ON redemption_deliveries
  FOR SELECT USING (true);
CREATE POLICY "redemption_deliveries_admin_insert" ON redemption_deliveries
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "redemption_deliveries_admin_update" ON redemption_deliveries
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "redemption_deliveries_admin_delete" ON redemption_deliveries
  FOR DELETE USING (auth.role() = 'authenticated');

-- Keep audit_log / rsvp_attempts tables (harmless, empty in rollback)

-- Now safe: all policies referencing is_admin() are dropped above.
DROP FUNCTION IF EXISTS public.is_admin();

COMMIT;
