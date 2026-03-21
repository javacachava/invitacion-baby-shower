-- ============================================================
-- Baby Shower Admin — DB Migration v2
-- Run this in Supabase SQL Editor
-- ============================================================

-- Add seat_number column to guests
ALTER TABLE public.guests ADD COLUMN IF NOT EXISTS seat_number text;

-- Index for seat queries
CREATE INDEX IF NOT EXISTS idx_guests_seat ON public.guests(seat_number);
