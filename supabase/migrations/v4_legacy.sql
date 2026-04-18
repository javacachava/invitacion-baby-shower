-- Migration v4: Fix event time to 2:30 PM
-- Run this in the Supabase SQL Editor

UPDATE events
SET event_date = '2026-04-18 14:30:00+00'
WHERE event_date::date = '2026-04-18';
