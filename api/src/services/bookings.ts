import type { PoolClient } from 'pg';
import { pool } from '../db/pool.js';
import { withTransaction } from '../db/tx.js';
import { HttpError } from '../http/errors.js';
import type { AmbulanceType, Priority } from '../domain/dispatch.js';
import type { LatLng } from '../domain/geo.js';
import { allowedNext } from '../domain/status.js';
import type { BookingStatus } from '../domain/status.js';

// ---------- Shapes returned by the API (camelCase) ----------

export type Booking = {
  id: string;
  patientName: string;
  phone: string;
  pickup: LatLng;
  destinationHospital: string;
  priority: Priority;
  status: BookingStatus;
  /** Statuses this booking may move to next; the UI draws its buttons from this. */
  allowedNext: readonly BookingStatus[];
  ambulance: { id: string; vehicleNumber: string; type: AmbulanceType } | null;
  etaMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
};

export type StatusChange = { fromStatus: BookingStatus | null; toStatus: BookingStatus; changedAt: Date };

export type BookingWithHistory = Booking & { history: StatusChange[] };

export type NewBooking = {
  patientName: string;
  phone: string;
  pickup: LatLng;
  destinationHospital: string;
  priority: Priority;
};

export type BookingFilters = {
  statuses?: BookingStatus[] | undefined;
  priority?: Priority | undefined;
  page: number;
  limit: number;
};

export type Page<T> = { data: T[]; page: number; limit: number; total: number };

// ---------- Row mapping (snake_case SQL -> camelCase JSON) ----------

type BookingRow = {
  id: string;
  patient_name: string;
  phone: string;
  pickup_lat: number;
  pickup_lng: number;
  destination_hospital: string;
  priority: Priority;
  status: BookingStatus;
  eta_minutes: number | null;
  created_at: Date;
  updated_at: Date;
  ambulance_id: string | null;
  vehicle_number: string | null;
  ambulance_type: AmbulanceType | null;
};

/** Every booking query selects these columns so toBooking() can map any of them. */
export const BOOKING_SELECT = `
  SELECT b.id, b.patient_name, b.phone, b.pickup_lat, b.pickup_lng, b.destination_hospital,
         b.priority, b.status, b.eta_minutes, b.created_at, b.updated_at,
         a.id AS ambulance_id, a.vehicle_number, a.type AS ambulance_type
  FROM bookings b
  LEFT JOIN ambulances a ON a.id = b.ambulance_id`;

export function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    patientName: row.patient_name,
    phone: row.phone,
    pickup: { lat: row.pickup_lat, lng: row.pickup_lng },
    destinationHospital: row.destination_hospital,
    priority: row.priority,
    status: row.status,
    allowedNext: allowedNext(row.status),
    ambulance:
      row.ambulance_id && row.vehicle_number && row.ambulance_type
        ? { id: row.ambulance_id, vehicleNumber: row.vehicle_number, type: row.ambulance_type }
        : null,
    etaMinutes: row.eta_minutes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Queries ----------

export async function createBooking(input: NewBooking): Promise<Booking> {
  const id = await withTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO bookings (patient_name, phone, pickup_lat, pickup_lng, destination_hospital, priority)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [input.patientName, input.phone, input.pickup.lat, input.pickup.lng, input.destinationHospital, input.priority],
    );
    const bookingId = inserted.rows[0]!.id;

    await client.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status) VALUES ($1, NULL, 'requested')`,
      [bookingId],
    );
    return bookingId;
  });

  const booking = await findBooking(id);
  if (!booking) throw new Error(`Booking ${id} vanished right after it was created`);
  return booking;
}

/**
 * Lists bookings, critical first (enum order), then oldest first. Filters are combined with AND.
 * Every value goes in as a $n parameter; only the fixed clause text is joined.
 */
export async function listBookings(filters: BookingFilters): Promise<Page<Booking>> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.statuses && filters.statuses.length > 0) {
    params.push(filters.statuses);
    where.push(`b.status = ANY($${params.length}::booking_status[])`);
  }
  if (filters.priority) {
    params.push(filters.priority);
    where.push(`b.priority = $${params.length}`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  // Count and page in one read-only REPEATABLE READ transaction, so both see the same snapshot and
  // "total" always agrees with the rows, even while dispatchers are changing bookings.
  return withTransaction(async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const countResult = await client.query<{ total: string }>(
      `SELECT count(*) AS total FROM bookings b ${whereSql}`,
      params,
    );
    const rows = await client.query<BookingRow>(
      `${BOOKING_SELECT}
       ${whereSql}
       ORDER BY b.priority, b.created_at, b.id
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filters.limit, (filters.page - 1) * filters.limit],
    );

    return {
      data: rows.rows.map(toBooking),
      page: filters.page,
      limit: filters.limit,
      total: Number(countResult.rows[0]?.total ?? 0),
    };
  });
}

/** Anything that can run a query: the pool, or a transaction's client to read inside that transaction. */
export type Queryable = Pick<PoolClient, 'query'>;

export async function findBooking(id: string, db: Queryable = pool): Promise<Booking | null> {
  const result = await db.query<BookingRow>(`${BOOKING_SELECT} WHERE b.id = $1`, [id]);
  const row = result.rows[0];
  return row ? toBooking(row) : null;
}

export async function getBookingWithHistory(id: string): Promise<BookingWithHistory> {
  const booking = await findBooking(id);
  if (!booking) throw new HttpError(404, `Booking ${id} not found`);

  const history = await pool.query<{ from_status: BookingStatus | null; to_status: BookingStatus; changed_at: Date }>(
    `SELECT from_status, to_status, changed_at
     FROM booking_status_history
     WHERE booking_id = $1
     ORDER BY changed_at, id`,
    [id],
  );

  return {
    ...booking,
    history: history.rows.map((h) => ({ fromStatus: h.from_status, toStatus: h.to_status, changedAt: h.changed_at })),
  };
}
