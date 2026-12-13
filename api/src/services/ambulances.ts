import { pool } from '../db/pool.js';
import type { AmbulanceType } from '../domain/dispatch.js';
import type { LatLng } from '../domain/geo.js';

export type AmbulanceStatus = 'available' | 'busy';

export type Ambulance = {
  id: string;
  vehicleNumber: string;
  type: AmbulanceType;
  location: LatLng;
  status: AmbulanceStatus;
  /** The active booking this ambulance is on, if any. */
  activeBookingId: string | null;
  updatedAt: Date;
};

export type AmbulanceFilters = {
  status?: AmbulanceStatus | undefined;
  type?: AmbulanceType | undefined;
};

type AmbulanceRow = {
  id: string;
  vehicle_number: string;
  type: AmbulanceType;
  lat: number;
  lng: number;
  status: AmbulanceStatus;
  active_booking_id: string | null;
  updated_at: Date;
};

export async function listAmbulances(filters: AmbulanceFilters): Promise<Ambulance[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.status) {
    params.push(filters.status);
    where.push(`a.status = $${params.length}`);
  }
  if (filters.type) {
    params.push(filters.type);
    where.push(`a.type = $${params.length}`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  // The partial unique index guarantees at most one active booking per ambulance,
  // so this join never duplicates a row.
  const result = await pool.query<AmbulanceRow>(
    `SELECT a.id, a.vehicle_number, a.type, a.lat, a.lng, a.status, a.updated_at,
            b.id AS active_booking_id
     FROM ambulances a
     LEFT JOIN bookings b
       ON b.ambulance_id = a.id AND b.status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital')
     ${whereSql}
     ORDER BY a.vehicle_number`,
    params,
  );

  return result.rows.map((r) => ({
    id: r.id,
    vehicleNumber: r.vehicle_number,
    type: r.type,
    location: { lat: r.lat, lng: r.lng },
    status: r.status,
    activeBookingId: r.active_booking_id,
    updatedAt: r.updated_at,
  }));
}
