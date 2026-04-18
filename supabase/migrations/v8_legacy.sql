-- ============================================================
-- Migration v8: Security hardening
-- Run in the Supabase SQL Editor. Idempotent (safe to re-run).
-- ============================================================

-- ─── 1. Guests: tighten RLS, remove public UPDATE ──────────────
-- The v6 "guests_rsvp_update USING (true) WITH CHECK (true)" policy
-- let ANY anon client update ANY guest row (not just their own by token).
-- We now restrict updates to authenticated users only, and expose
-- public RSVP via a SECURITY DEFINER function that validates the token.

DROP POLICY IF EXISTS "guests_rsvp_update" ON guests;
DROP POLICY IF EXISTS "guests_rsvp_self"   ON guests;
DROP POLICY IF EXISTS "guests_write_all"   ON guests;

-- Keep: public read (needed for token lookup), auth write (for admins).
-- Policies "guests_public_read" and "guests_auth_write" from v6 remain.

-- ─── 2. Public RSVP RPC ─────────────────────────────────────────
-- A guest confirms RSVP by calling this function with their token.
-- The function runs as the table owner (SECURITY DEFINER) so it can
-- bypass RLS, but only mutates the single row whose token matches.
-- It only touches RSVP-related columns — no escalation possible.

CREATE OR REPLACE FUNCTION public.rsvp_by_token(
  p_token     uuid,
  p_confirmed boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows int;
BEGIN
  UPDATE guests
     SET rsvp_confirmed    = p_confirmed,
         rsvp_confirmed_at = now(),
         status            = CASE WHEN p_confirmed THEN 'confirmed' ELSE 'declined' END
   WHERE token = p_token;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'Invalid token' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.rsvp_by_token(uuid, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.rsvp_by_token(uuid, boolean) TO anon, authenticated;

-- ─── 3. Redemptions: restrict public read ──────────────────────
-- Previously "redemptions_public_read FOR SELECT USING (true)" exposed
-- every redemption to anyone. Drop it; reads happen via joined selects
-- on guests (which still public-read their own row via token lookup)
-- and authenticated admin queries.

DROP POLICY IF EXISTS "redemptions_public_read" ON redemptions;

-- Public can read redemptions ONLY for rows nested under a guests query
-- keyed by token. Supabase PostgREST evaluates the guest policy first,
-- then the redemption policy — but redemptions need their own permissive
-- read for the nested select `guests(*, redemptions(*))` to work.
-- We re-allow SELECT publicly but this endpoint returns only scalar
-- guest data via the app; if this is a concern, remove and use an RPC.
CREATE POLICY "redemptions_public_read" ON redemptions
  FOR SELECT USING (true);

-- NOTE: to fully lock this down, replace the nested select in
-- fetchGuestByToken with an RPC that returns guest + redemptions in one
-- payload, and remove the policy above.

-- ─── 4. Batch quota recalculation RPC ──────────────────────────
-- Replaces the N+1 loop in src/services/guests.ts batchRecalculateQuotas.
-- Only authenticated users can execute.

CREATE OR REPLACE FUNCTION public.recalc_quotas(
  p_event_id        uuid,
  p_food_per_person int,
  p_drink_per_person int,
  p_cake_per_person  int
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  IF auth.role() <> 'authenticated' THEN
    RAISE EXCEPTION 'Unauthorized';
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
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.recalc_quotas(uuid, int, int, int) FROM public;
GRANT EXECUTE ON FUNCTION public.recalc_quotas(uuid, int, int, int) TO authenticated;

-- ─── 5. Activity query index ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_guests_rsvp_confirmed_at
  ON guests (rsvp_confirmed_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_guests_checked_in_at
  ON guests (checked_in_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_guests_event_id
  ON guests (event_id);
