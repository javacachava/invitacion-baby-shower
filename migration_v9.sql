-- ============================================================
-- Migration v9: Broadcast history
-- Stores WhatsApp broadcast campaigns initiated from the admin.
-- Actual message delivery is via wa.me chain-links (no WA API),
-- so this table is a log — it records *what was sent* and *to how
-- many*, not per-recipient delivery receipts.
-- ============================================================

CREATE TABLE IF NOT EXISTS broadcasts (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id        UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  template        TEXT NOT NULL,
  recipient_filter JSONB NOT NULL DEFAULT '{}'::jsonb,
  recipient_count INT  NOT NULL DEFAULT 0,
  sent_count      INT  NOT NULL DEFAULT 0,
  sent_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_broadcasts_event_created
  ON broadcasts(event_id, created_at DESC);

ALTER TABLE broadcasts ENABLE ROW LEVEL SECURITY;

-- Admin-only: no public exposure of broadcast templates/counts.
DROP POLICY IF EXISTS "broadcasts_auth_read"  ON broadcasts;
DROP POLICY IF EXISTS "broadcasts_auth_write" ON broadcasts;

CREATE POLICY "broadcasts_auth_read" ON broadcasts
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "broadcasts_auth_write" ON broadcasts
  FOR ALL USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');
