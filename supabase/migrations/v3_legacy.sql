-- Migration v3: Per-person quota config on events
-- Run this in the Supabase SQL Editor

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS food_per_person  integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS drink_per_person integer DEFAULT 2,
  ADD COLUMN IF NOT EXISTS cake_per_person  integer DEFAULT 1;
