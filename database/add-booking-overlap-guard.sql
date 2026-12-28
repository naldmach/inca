-- Stop two bookings for the same unit from overlapping.
-- Pending and confirmed bookings hold their nights; rejected, cancelled and
-- completed ones don't. Check-out day is free for the next guest to check in.
--
-- Safe to run more than once. It fails if overlapping pending or confirmed
-- bookings already exist; sort those out first.

CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_overlap'
  ) THEN
    ALTER TABLE bookings
      ADD CONSTRAINT bookings_no_overlap
      EXCLUDE USING gist (
        property_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
      )
      WHERE (status IN ('pending', 'confirmed'));
  END IF;
END $$;
