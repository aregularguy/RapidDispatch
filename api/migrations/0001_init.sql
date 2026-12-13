-- Up Migration

CREATE TYPE ambulance_type AS ENUM ('BLS', 'ALS');
CREATE TYPE ambulance_status AS ENUM ('available', 'busy');
CREATE TYPE booking_priority AS ENUM ('critical', 'urgent', 'normal');
CREATE TYPE booking_status AS ENUM (
  'requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital', 'completed', 'cancelled'
);

CREATE TABLE ambulances (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_number text NOT NULL UNIQUE,
  type           ambulance_type NOT NULL,
  lat            double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng            double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  status         ambulance_status NOT NULL DEFAULT 'available',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ambulances_status_idx ON ambulances (status);

CREATE TABLE bookings (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_name         text NOT NULL,
  phone                text NOT NULL,
  pickup_lat           double precision NOT NULL CHECK (pickup_lat BETWEEN -90 AND 90),
  pickup_lng           double precision NOT NULL CHECK (pickup_lng BETWEEN -180 AND 180),
  destination_hospital text NOT NULL,
  priority             booking_priority NOT NULL,
  status               booking_status NOT NULL DEFAULT 'requested',
  ambulance_id         uuid REFERENCES ambulances (id),
  eta_minutes          integer CHECK (eta_minutes >= 0),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),

  -- An unassigned booking has no ambulance; once assigned it must keep one.
  -- A cancelled booking may or may not have had an ambulance.
  CONSTRAINT bookings_ambulance_matches_status CHECK (
    (status = 'requested' AND ambulance_id IS NULL)
    OR (status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital', 'completed')
        AND ambulance_id IS NOT NULL)
    OR status = 'cancelled'
  )
);

-- The double-assignment guard: an ambulance can be on at most one active booking.
-- Even if application code had a bug, the database rejects the second assignment.
CREATE UNIQUE INDEX bookings_one_active_per_ambulance
  ON bookings (ambulance_id)
  WHERE status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital');

-- Serves the board and list query: filter by status, order by priority then age.
CREATE INDEX bookings_status_priority_created_idx ON bookings (status, priority, created_at);

CREATE TABLE booking_status_history (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id  uuid NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  from_status booking_status,
  to_status   booking_status NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX booking_status_history_booking_idx ON booking_status_history (booking_id, changed_at);

-- Down Migration

DROP TABLE IF EXISTS booking_status_history;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS ambulances;
DROP TYPE IF EXISTS booking_status;
DROP TYPE IF EXISTS booking_priority;
DROP TYPE IF EXISTS ambulance_status;
DROP TYPE IF EXISTS ambulance_type;
