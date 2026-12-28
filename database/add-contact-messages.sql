-- Messages sent from the public contact page.
--
-- Visitors can only insert. There is no SELECT policy, so the anon key can
-- never read messages back; the admin inbox reads them with the service role,
-- which bypasses RLS. The CHECK constraints cap what a direct insert with the
-- public anon key can store.

CREATE TABLE IF NOT EXISTS contact_messages (
  id          BIGSERIAL PRIMARY KEY,
  first_name  TEXT NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 100),
  last_name   TEXT CHECK (last_name IS NULL OR char_length(last_name) <= 100),
  email       TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email LIKE '%@%'),
  subject     TEXT CHECK (subject IS NULL OR char_length(subject) <= 200),
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 5000),
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contact_messages_created_at_idx
  ON contact_messages (created_at DESC);

ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can send a contact message" ON contact_messages;
CREATE POLICY "Anyone can send a contact message"
  ON contact_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (status = 'new');

GRANT INSERT ON contact_messages TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE contact_messages_id_seq TO anon, authenticated;
