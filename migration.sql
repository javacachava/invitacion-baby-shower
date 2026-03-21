-- ============================================================
-- Baby Shower Admin — DB Migration
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Create redemption_deliveries table (for quantity history tracking)
CREATE TABLE IF NOT EXISTS public.redemption_deliveries (
  id            uuid         DEFAULT gen_random_uuid() PRIMARY KEY,
  guest_id      uuid         NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
  type          text         NOT NULL CHECK (type IN ('food','drink','cake')),
  quantity      integer      NOT NULL DEFAULT 1 CHECK (quantity > 0),
  delivered_at  timestamptz  NOT NULL DEFAULT now(),
  delivered_by  uuid         REFERENCES auth.users(id) ON DELETE SET NULL,
  notes         text,
  created_at    timestamptz  NOT NULL DEFAULT now()
);

ALTER TABLE public.redemption_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth_manage_deliveries"
  ON public.redemption_deliveries FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- 2. Performance indexes
CREATE INDEX IF NOT EXISTS idx_rd_guest ON public.redemption_deliveries(guest_id);
CREATE INDEX IF NOT EXISTS idx_guests_event ON public.guests(event_id);
CREATE INDEX IF NOT EXISTS idx_guests_rsvp_ts ON public.guests(rsvp_confirmed_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_guests_checkin_ts ON public.guests(checked_in_at DESC NULLS LAST);
