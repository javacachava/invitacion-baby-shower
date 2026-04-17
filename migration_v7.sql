-- Migration v7: Add godparent/honor invitation fields to guests table

ALTER TABLE guests ADD COLUMN IF NOT EXISTS is_godparent BOOLEAN DEFAULT FALSE NOT NULL;
ALTER TABLE guests ADD COLUMN IF NOT EXISTS godparent_photo_url TEXT;
