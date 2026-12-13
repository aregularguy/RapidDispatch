-- Up Migration

-- GET /bookings sorts by (priority, created_at) and can filter by priority alone; the existing
-- (status, priority, created_at) index only helps when status is filtered too.
CREATE INDEX bookings_priority_created_idx ON bookings (priority, created_at);

-- GET /ambulances?type=ALS|BLS
CREATE INDEX ambulances_type_idx ON ambulances (type);

-- Down Migration

DROP INDEX IF EXISTS ambulances_type_idx;
DROP INDEX IF EXISTS bookings_priority_created_idx;
