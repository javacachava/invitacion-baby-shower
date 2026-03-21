-- Migration v5: Extended event configuration
-- Run this in the Supabase SQL Editor

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS dress_code            text,
  ADD COLUMN IF NOT EXISTS dress_code_detail     text,
  ADD COLUMN IF NOT EXISTS parents_message       text,
  ADD COLUMN IF NOT EXISTS parents_photo_2_url   text,
  ADD COLUMN IF NOT EXISTS gallery_photos        jsonb    DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS color_primary         text     DEFAULT '#c47a8a',
  ADD COLUMN IF NOT EXISTS color_secondary       text     DEFAULT '#9b7fa6',
  ADD COLUMN IF NOT EXISTS color_background      text     DEFAULT '#fdf6f0',
  ADD COLUMN IF NOT EXISTS color_accent          text     DEFAULT '#b5836e',
  ADD COLUMN IF NOT EXISTS color_text            text     DEFAULT '#3d2c2c',
  ADD COLUMN IF NOT EXISTS admin_color_accent    text     DEFAULT '#c97d6e',
  ADD COLUMN IF NOT EXISTS total_seats           integer  DEFAULT 80,
  ADD COLUMN IF NOT EXISTS seat_prefix           text     DEFAULT '',
  ADD COLUMN IF NOT EXISTS welcome_enabled       boolean  DEFAULT true,
  ADD COLUMN IF NOT EXISTS welcome_harmony_msg   text,
  ADD COLUMN IF NOT EXISTS welcome_games_msg     text,
  ADD COLUMN IF NOT EXISTS welcome_custom_sections jsonb  DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS whatsapp_number       text,
  ADD COLUMN IF NOT EXISTS whatsapp_message      text,
  ADD COLUMN IF NOT EXISTS show_playlist         boolean  DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_gallery          boolean  DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_gift_list        boolean  DEFAULT false;
