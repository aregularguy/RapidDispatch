-- Up Migration

-- The daily summary selects one day's bookings by created_at. The existing
-- (status, priority, created_at) index can't serve a range on created_at alone.
CREATE INDEX bookings_created_at_idx ON bookings (created_at);

-- Down Migration

DROP INDEX IF EXISTS bookings_created_at_idx;
