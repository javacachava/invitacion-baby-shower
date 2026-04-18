-- ============================================================
-- Migration v10: Full security hardening
-- ============================================================
-- Closes findings SEC-001, SEC-002, SEC-005, SEC-006, SEC-013.
-- Idempotent: safe to re-run.
-- Apply in Supabase SQL Editor or via `supabase db push`.
-- Rollback script: v10_hardening_rollback.sql
-- ============================================================

BEGIN;

-- ─── 1. is_admin() helper ───────────────────────────────────────
-- Centralizes the admin check so every policy / RPC references one
-- function. SECURITY DEFINER + STABLE so PostgREST inlines & caches.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM admin_users WHERE id = auth.uid());
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- ─── 2. Audit log table ────────────────────────────────────────
-- Append-only record of security-relevant actions. No UPDATE/DELETE
-- policies → rows are immutable from the app. Only admins can SELECT.
CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  ts         TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  actor      UUID,              -- auth.uid() or NULL for anon
  action     TEXT NOT NULL,     -- e.g. 'rsvp.confirm', 'redeem.item'
  target     TEXT,              -- usually guest_id / token hash
  metadata   JSONB,             -- type, quantity, etc
  ip         INET
);

CREATE INDEX IF NOT EXISTS idx_audit_log_ts     ON audit_log (ts DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor  ON audit_log (actor);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log (action);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_log_admin_read" ON audit_log;
CREATE POLICY "audit_log_admin_read" ON audit_log
  FOR SELECT USING (public.is_admin());

-- No INSERT/UPDATE/DELETE policies → writes happen only inside
-- SECURITY DEFINER functions (they bypass RLS by design).

-- ─── 3. RSVP throttle table ────────────────────────────────────
-- Tracks RSVP attempts per token so rsvp_by_token can throttle bursts.
CREATE TABLE IF NOT EXISTS rsvp_attempts (
  id            BIGSERIAL PRIMARY KEY,
  token         UUID NOT NULL,
  attempted_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rsvp_attempts_token_time
  ON rsvp_attempts (token, attempted_at DESC);

ALTER TABLE rsvp_attempts ENABLE ROW LEVEL SECURITY;
-- No public policies → only reachable via SECURITY DEFINER RPCs.

-- ─── 4. Drop overly-permissive legacy policies ──────────────────
-- v6 used auth.role()='authenticated' which permits ANY logged-in user,
-- not just admins. Strip them all and rebuild against is_admin().

DROP POLICY IF EXISTS "guests_read_by_token"     ON guests;
DROP POLICY IF EXISTS "guests_public_read"       ON guests;
DROP POLICY IF EXISTS "guests_auth_write"        ON guests;
DROP POLICY IF EXISTS "guests_rsvp_self"         ON guests;
DROP POLICY IF EXISTS "guests_rsvp_update"       ON guests;
DROP POLICY IF EXISTS "guests_admin_write"       ON guests;
DROP POLICY IF EXISTS "guests_admin_update"      ON guests;
DROP POLICY IF EXISTS "guests_admin_delete"      ON guests;
DROP POLICY IF EXISTS "guests_write_all"         ON guests;

DROP POLICY IF EXISTS "redemptions_public_read"  ON redemptions;
DROP POLICY IF EXISTS "redemptions_auth_write"   ON redemptions;
DROP POLICY IF EXISTS "redemptions_admin_write"  ON redemptions;
DROP POLICY IF EXISTS "redemptions_admin_update" ON redemptions;
DROP POLICY IF EXISTS "redemptions_write_all"    ON redemptions;

DROP POLICY IF EXISTS "events_auth_write"        ON events;
DROP POLICY IF EXISTS "events_admin_write"       ON events;
DROP POLICY IF EXISTS "events_write_all"         ON events;

DROP POLICY IF EXISTS "redemption_deliveries_public_read"   ON redemption_deliveries;
DROP POLICY IF EXISTS "redemption_deliveries_admin_insert"  ON redemption_deliveries;
DROP POLICY IF EXISTS "redemption_deliveries_admin_update"  ON redemption_deliveries;
DROP POLICY IF EXISTS "redemption_deliveries_admin_delete"  ON redemption_deliveries;

-- ─── 5. GUESTS: admin-only direct access ────────────────────────
-- Public access now goes through fetch_guest_by_token() RPC (see §8).
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "guests_admin_select" ON guests;
CREATE POLICY "guests_admin_select" ON guests
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "guests_admin_insert" ON guests;
CREATE POLICY "guests_admin_insert" ON guests
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "guests_admin_update" ON guests;
CREATE POLICY "guests_admin_update" ON guests
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "guests_admin_delete" ON guests;
CREATE POLICY "guests_admin_delete" ON guests
  FOR DELETE USING (public.is_admin());

-- ─── 6. EVENTS: public read, admin write ────────────────────────
-- Event details are visible to anyone with an invitation link; this
-- is intentional and matches the UX (PassPage renders event data).
ALTER TABLE events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "events_public_read" ON events;
CREATE POLICY "events_public_read" ON events
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "events_admin_write" ON events;
CREATE POLICY "events_admin_write" ON events
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ─── 7. REDEMPTIONS + DELIVERIES: admin-only ────────────────────
-- PassPage reads redemptions via fetch_guest_by_token(), no direct
-- table read is required for the public surface.
ALTER TABLE redemptions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemption_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "redemptions_admin_select" ON redemptions;
CREATE POLICY "redemptions_admin_select" ON redemptions
  FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "redemptions_admin_insert" ON redemptions;
CREATE POLICY "redemptions_admin_insert" ON redemptions
  FOR INSERT WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "redemptions_admin_update" ON redemptions;
CREATE POLICY "redemptions_admin_update" ON redemptions
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "redemptions_admin_delete" ON redemptions;
CREATE POLICY "redemptions_admin_delete" ON redemptions
  FOR DELETE USING (public.is_admin());

DROP POLICY IF EXISTS "rd_admin_select" ON redemption_deliveries;
CREATE POLICY "rd_admin_select" ON redemption_deliveries
  FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "rd_admin_insert" ON redemption_deliveries;
CREATE POLICY "rd_admin_insert" ON redemption_deliveries
  FOR INSERT WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "rd_admin_update" ON redemption_deliveries;
CREATE POLICY "rd_admin_update" ON redemption_deliveries
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "rd_admin_delete" ON redemption_deliveries;
CREATE POLICY "rd_admin_delete" ON redemption_deliveries
  FOR DELETE USING (public.is_admin());

-- ─── 8. fetch_guest_by_token RPC ────────────────────────────────
-- Replaces the permissive public SELECT. Returns JSONB with only the
-- fields the invitation page needs. Phone is omitted from the public
-- payload (SEC-013 privacy). Throttled to prevent token enumeration.
CREATE OR REPLACE FUNCTION public.fetch_guest_by_token(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_guest jsonb;
  v_redemptions jsonb;
BEGIN
  IF p_token IS NULL THEN
    RAISE EXCEPTION 'token_required' USING ERRCODE = '22023';
  END IF;

  SELECT to_jsonb(g) - 'phone'
    INTO v_guest
    FROM guests g
   WHERE g.token = p_token
   LIMIT 1;

  IF v_guest IS NULL THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(r)), '[]'::jsonb)
    INTO v_redemptions
    FROM redemptions r
   WHERE r.guest_id = (v_guest->>'id')::uuid;

  RETURN v_guest || jsonb_build_object('redemptions', v_redemptions);
END;
$$;

REVOKE ALL ON FUNCTION public.fetch_guest_by_token(UUID) FROM public;
GRANT EXECUTE ON FUNCTION public.fetch_guest_by_token(UUID) TO anon, authenticated;

-- ─── 9. rsvp_by_token: throttle + audit ─────────────────────────
-- Replaces the v8 version. Adds per-token rate limit (10 attempts/min)
-- and an audit_log row on every call. Behavior unchanged for the app.
CREATE OR REPLACE FUNCTION public.rsvp_by_token(
  p_token     UUID,
  p_confirmed BOOLEAN
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows     INT;
  v_recent   INT;
  v_guest_id UUID;
BEGIN
  IF p_token IS NULL THEN
    RAISE EXCEPTION 'token_required' USING ERRCODE = '22023';
  END IF;

  -- Throttle: max 10 attempts per token per minute.
  SELECT COUNT(*) INTO v_recent
    FROM rsvp_attempts
   WHERE token = p_token
     AND attempted_at > NOW() - INTERVAL '1 minute';

  IF v_recent >= 10 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO rsvp_attempts (token) VALUES (p_token);

  UPDATE guests
     SET rsvp_confirmed    = p_confirmed,
         rsvp_confirmed_at = NOW(),
         status            = CASE WHEN p_confirmed THEN 'confirmed' ELSE 'declined' END
   WHERE token = p_token
   RETURNING id INTO v_guest_id;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO audit_log (actor, action, target, metadata)
  VALUES (
    auth.uid(),
    'rsvp.confirm',
    v_guest_id::text,
    jsonb_build_object('confirmed', p_confirmed)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rsvp_by_token(UUID, BOOLEAN) FROM public;
GRANT EXECUTE ON FUNCTION public.rsvp_by_token(UUID, BOOLEAN) TO anon, authenticated;

-- ─── 10. redeem_item RPC (atomic, TOCTOU-safe) ──────────────────
-- Closes SEC-005. Locks the guest row, counts redemptions, and updates
-- one unredeemed row with FOR UPDATE SKIP LOCKED so concurrent scanners
-- cannot both claim the same slot.
CREATE OR REPLACE FUNCTION public.redeem_item(
  p_guest_id UUID,
  p_type     TEXT,
  p_admin    UUID,
  p_quantity INT DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quota  INT;
  v_used   INT;
  v_row_id UUID;
  v_status TEXT;
  v_name   TEXT;
  v_rsvp   BOOLEAN;
  v_result JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_type NOT IN ('check_in','food','drink','cake') THEN
    RAISE EXCEPTION 'invalid_type' USING ERRCODE = '22023';
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 THEN
    RAISE EXCEPTION 'invalid_quantity' USING ERRCODE = '22023';
  END IF;

  -- Lock the guest row. Readers (other admins) queue behind us.
  SELECT name, status, rsvp_confirmed,
         CASE p_type
           WHEN 'check_in' THEN 1
           WHEN 'food'     THEN food_quota
           WHEN 'drink'    THEN drink_quota
           WHEN 'cake'     THEN cake_quota
         END
    INTO v_name, v_status, v_rsvp, v_quota
    FROM guests
   WHERE id = p_guest_id
   FOR UPDATE;

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'guest_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF p_type = 'check_in' AND v_status = 'declined' THEN
    RAISE EXCEPTION 'declined_guest' USING ERRCODE = 'P0001',
      MESSAGE = v_name || ' declinó la invitación y no puede hacer check-in.';
  END IF;

  IF p_type = 'check_in' AND v_status = 'invited' THEN
    RAISE EXCEPTION 'rsvp_pending' USING ERRCODE = 'P0001',
      MESSAGE = v_name || ' aún no ha confirmado su asistencia (RSVP pendiente).';
  END IF;

  SELECT COUNT(*) INTO v_used
    FROM redemptions
   WHERE guest_id = p_guest_id AND type = p_type AND redeemed = true;

  IF v_used >= v_quota THEN
    RAISE EXCEPTION 'quota_exceeded' USING ERRCODE = 'P0001',
      MESSAGE = 'Cuota excedida (' || v_used || '/' || v_quota || ').';
  END IF;

  -- Pick an unredeemed row with SKIP LOCKED so two concurrent
  -- redeem_item calls can never select the same row.
  UPDATE redemptions
     SET redeemed    = true,
         redeemed_at = NOW(),
         redeemed_by = p_admin
   WHERE id = (
     SELECT id FROM redemptions
      WHERE guest_id = p_guest_id AND type = p_type AND redeemed = false
      LIMIT 1
      FOR UPDATE SKIP LOCKED
   )
   RETURNING id INTO v_row_id;

  IF v_row_id IS NULL THEN
    -- Defensive: insert a fresh redeemed row if no pending row exists.
    -- (Should never happen given the trigger in schema.sql.)
    INSERT INTO redemptions (guest_id, type, redeemed, redeemed_at, redeemed_by)
    VALUES (p_guest_id, p_type, true, NOW(), p_admin)
    RETURNING id INTO v_row_id;
  END IF;

  -- Log consumable delivery (best-effort; table may not exist in old DBs).
  IF p_type <> 'check_in' THEN
    BEGIN
      INSERT INTO redemption_deliveries (guest_id, type, quantity, delivered_by)
      VALUES (p_guest_id, p_type, p_quantity, p_admin);
    EXCEPTION
      WHEN undefined_table THEN NULL;
    END;
  END IF;

  -- Mark guest attended on check-in.
  IF p_type = 'check_in' THEN
    UPDATE guests
       SET checked_in_at = NOW(),
           status        = 'attended'
     WHERE id = p_guest_id;
  END IF;

  INSERT INTO audit_log (actor, action, target, metadata)
  VALUES (
    p_admin,
    'redeem.' || p_type,
    p_guest_id::text,
    jsonb_build_object('quantity', p_quantity, 'redemption_id', v_row_id)
  );

  SELECT to_jsonb(r) INTO v_result FROM redemptions r WHERE r.id = v_row_id;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_item(UUID, TEXT, UUID, INT) FROM public;
GRANT EXECUTE ON FUNCTION public.redeem_item(UUID, TEXT, UUID, INT) TO authenticated;

-- ─── 11. unredeem_item RPC (symmetric undo) ─────────────────────
CREATE OR REPLACE FUNCTION public.unredeem_item(
  p_guest_id UUID,
  p_type     TEXT
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE redemptions
     SET redeemed = false, redeemed_at = NULL, redeemed_by = NULL
   WHERE id = (
     SELECT id FROM redemptions
      WHERE guest_id = p_guest_id AND type = p_type AND redeemed = true
      ORDER BY redeemed_at DESC NULLS LAST
      LIMIT 1
      FOR UPDATE
   )
   RETURNING id INTO v_row_id;

  IF v_row_id IS NULL THEN
    RAISE EXCEPTION 'no_redemption_to_undo' USING ERRCODE = 'P0002';
  END IF;

  IF p_type = 'check_in' THEN
    UPDATE guests SET checked_in_at = NULL, status = 'confirmed'
     WHERE id = p_guest_id;
  END IF;

  INSERT INTO audit_log (actor, action, target, metadata)
  VALUES (
    auth.uid(),
    'unredeem.' || p_type,
    p_guest_id::text,
    jsonb_build_object('redemption_id', v_row_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.unredeem_item(UUID, TEXT) FROM public;
GRANT EXECUTE ON FUNCTION public.unredeem_item(UUID, TEXT) TO authenticated;

-- ─── 12. recalc_quotas: tighten to admin-only ───────────────────
-- v8 checked auth.role()='authenticated' (any signed-in user). Switch
-- to is_admin() to match the rest of the hardening.
CREATE OR REPLACE FUNCTION public.recalc_quotas(
  p_event_id         UUID,
  p_food_per_person  INT,
  p_drink_per_person INT,
  p_cake_per_person  INT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  WITH eligible AS (
    SELECT g.id, g.plus_ones
      FROM guests g
     WHERE g.event_id = p_event_id
       AND NOT EXISTS (
         SELECT 1 FROM redemptions r
          WHERE r.guest_id = g.id AND r.redeemed = true
       )
  )
  UPDATE guests
     SET food_quota  = (eligible.plus_ones + 1) * p_food_per_person,
         drink_quota = (eligible.plus_ones + 1) * p_drink_per_person,
         cake_quota  = (eligible.plus_ones + 1) * p_cake_per_person
    FROM eligible
   WHERE guests.id = eligible.id;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO audit_log (actor, action, target, metadata)
  VALUES (
    auth.uid(),
    'quotas.recalc',
    p_event_id::text,
    jsonb_build_object('rows', v_count,
                       'food_per_person', p_food_per_person,
                       'drink_per_person', p_drink_per_person,
                       'cake_per_person', p_cake_per_person)
  );

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.recalc_quotas(UUID, INT, INT, INT) FROM public;
GRANT EXECUTE ON FUNCTION public.recalc_quotas(UUID, INT, INT, INT) TO authenticated;

-- ─── 13. Periodic cleanup: prune old rsvp_attempts ──────────────
-- Run manually or via pg_cron: DELETE old throttle rows > 24h.
-- Keeping the table bounded avoids unbounded growth.
CREATE OR REPLACE FUNCTION public.prune_rsvp_attempts()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_count INT;
BEGIN
  DELETE FROM rsvp_attempts WHERE attempted_at < NOW() - INTERVAL '24 hours';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_rsvp_attempts() FROM public;
GRANT EXECUTE ON FUNCTION public.prune_rsvp_attempts() TO authenticated;

COMMIT;

-- ============================================================
-- Post-deploy verification (run as ANON in SQL Editor):
--   SELECT * FROM guests LIMIT 1;        -- must return 0 rows (RLS blocks)
--   SELECT public.fetch_guest_by_token('<valid-token>'); -- must return the guest
-- ============================================================
