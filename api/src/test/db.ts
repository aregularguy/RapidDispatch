import { pool } from '../db/pool.js';
import type { AmbulanceType, Priority } from '../domain/dispatch.js';
import type { BookingStatus } from '../domain/status.js';

/** Empties every table. Call in beforeEach so each test starts from nothing. */
export async function resetDb(): Promise<void> {
  await pool.query('TRUNCATE booking_status_history, bookings, ambulances RESTART IDENTITY CASCADE');
}

type AmbulanceFixture = {
  vehicleNumber?: string;
  type?: AmbulanceType;
  lat?: number;
  lng?: number;
  status?: 'available' | 'busy';
};

let vehicleCounter = 0;

export async function insertAmbulance(fixture: AmbulanceFixture = {}): Promise<string> {
  vehicleCounter += 1;
  const result = await pool.query<{ id: string }>(
    `INSERT INTO ambulances (vehicle_number, type, lat, lng, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [
      fixture.vehicleNumber ?? `TEST ${String(vehicleCounter).padStart(4, '0')}`,
      fixture.type ?? 'BLS',
      fixture.lat ?? 17.4483,
      fixture.lng ?? 78.3915,
      fixture.status ?? 'available',
    ],
  );
  return result.rows[0]!.id;
}

type BookingFixture = {
  patientName?: string;
  priority?: Priority;
  status?: BookingStatus;
  ambulanceId?: string | null;
  createdAt?: Date;
};

/** Inserts a booking directly, bypassing the API, e.g. to control created_at or start mid-trip. */
export async function insertBooking(fixture: BookingFixture = {}): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO bookings
       (patient_name, phone, pickup_lat, pickup_lng, destination_hospital, priority, status, ambulance_id, created_at)
     VALUES ($1, '9876500000', 17.4483, 78.3915, 'Test Hospital', $2, $3, $4, $5)
     RETURNING id`,
    [
      fixture.patientName ?? 'Test Patient',
      fixture.priority ?? 'normal',
      fixture.status ?? 'requested',
      fixture.ambulanceId ?? null,
      fixture.createdAt ?? new Date(),
    ],
  );
  return result.rows[0]!.id;
}

/** Writes one status-history row at a chosen time (e.g. to control "minutes to pickup"). */
export async function insertHistory(
  bookingId: string,
  toStatus: BookingStatus,
  changedAt: Date,
  fromStatus: BookingStatus | null = null,
): Promise<void> {
  await pool.query(
    'INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_at) VALUES ($1, $2, $3, $4)',
    [bookingId, fromStatus, toStatus, changedAt],
  );
}

/** Reads an ambulance straight from the database, to check what an endpoint changed. */
export async function getAmbulanceRow(
  id: string,
): Promise<{ status: 'available' | 'busy'; lat: number; lng: number }> {
  const result = await pool.query<{ status: 'available' | 'busy'; lat: number; lng: number }>(
    'SELECT status, lat, lng FROM ambulances WHERE id = $1',
    [id],
  );
  return result.rows[0]!;
}

/** Number of active bookings per ambulance. Every value must be 1. */
export async function activeBookingsPerAmbulance(): Promise<number[]> {
  const result = await pool.query<{ n: string }>(
    `SELECT count(*) AS n FROM bookings
     WHERE status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital')
     GROUP BY ambulance_id`,
  );
  return result.rows.map((r) => Number(r.n));
}

export async function closeDb(): Promise<void> {
  await pool.end();
}
