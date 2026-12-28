-- Manual payments for the test run: the admin sets up where guests can pay
-- (bank, GCash, Maya or anything else), each with its own QR code, and the
-- guest scans it, pays, then submits the reference number and, if they like,
-- a screenshot. The admin confirms in the dashboard. No payment gateway.
--
-- Run this once in the Supabase SQL Editor. It only adds things: no existing
-- table, column or row is changed or removed.

-- 1. Payment methods the admin manages. Read and written only by the server
--    with the service role (RLS on, no policies), so the anon key can't list
--    or change them.
CREATE TABLE IF NOT EXISTS payment_methods (
  id              BIGSERIAL PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('bank', 'gcash', 'maya', 'other')),
  label           TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  account_name    TEXT NOT NULL CHECK (char_length(account_name) BETWEEN 1 AND 120),
  account_number  TEXT CHECK (account_number IS NULL OR char_length(account_number) <= 60),
  instructions    TEXT CHECK (instructions IS NULL OR char_length(instructions) <= 500),
  qr_image_url    TEXT,
  qr_image_path   TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE payment_methods ENABLE ROW LEVEL SECURITY;

-- 2. What the guest submits with a payment.
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS payment_method_id BIGINT REFERENCES payment_methods(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_proof_path TEXT,
  ADD COLUMN IF NOT EXISTS payment_submitted_at TIMESTAMPTZ;

-- 2b. Booking without an account: the guest's mobile number, and the sha256
--     of the key in the guest's private booking link (the key itself is
--     never stored).
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS guest_phone TEXT
    CHECK (guest_phone IS NULL OR char_length(guest_phone) <= 20),
  ADD COLUMN IF NOT EXISTS access_token_hash TEXT
    CHECK (access_token_hash IS NULL OR char_length(access_token_hash) = 64);

-- 3. Private storage for payment screenshots. Not public: the admin page
--    shows them through short-lived signed links made by the server.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('payment-proofs', 'payment-proofs', false, 4194304,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- QR code images go in the existing public property-images bucket under
-- payment-qr/, since guests need to see them.
