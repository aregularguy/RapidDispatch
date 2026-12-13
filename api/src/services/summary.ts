import { pool } from '../db/pool.js';
import { BOOKING_STATUSES } from '../domain/status.js';
import type { BookingStatus } from '../domain/status.js';

/** RapidDispatch serves one city, so "a day" is an Indian calendar day. */
export const SUMMARY_TIMEZONE = 'Asia/Kolkata';

export type DailySummary = {
  date: string;
  timezone: string;
  totalBookings: number;
  byStatus: Record<BookingStatus, number>;
  /** Mean minutes from booking creation to the ambulance reaching the patient; null if no trip got there. */
  averageMinutesToPickup: number | null;
  tripsReachedPickup: number;
};

/** Today's date (YYYY-MM-DD) in India. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SUMMARY_TIMEZONE }).format(now);
}

// The day's bounds are computed in SQL: midnight in India for `date`, up to (not including) the next
// midnight. Comparing created_at against a range keeps the query on bookings_created_at_idx.
const DAY_RANGE = `
  b.created_at >= ($1::date)::timestamp AT TIME ZONE '${SUMMARY_TIMEZONE}'
  AND b.created_at < ($1::date + 1)::timestamp AT TIME ZONE '${SUMMARY_TIMEZONE}'`;

export async function getDailySummary(date: string): Promise<DailySummary> {
  const counts = await pool.query<{ status: BookingStatus; n: string }>(
    `SELECT b.status, count(*) AS n FROM bookings b WHERE ${DAY_RANGE} GROUP BY b.status`,
    [date],
  );

  // The request time is the booking's created_at (its 'requested' history row is written in the same
  // transaction). If a booking somehow reached at_pickup twice, the first arrival counts.
  const pickup = await pool.query<{ avg_minutes: string | null; trips: string }>(
    `SELECT avg(extract(epoch FROM first_pickup - created_at) / 60) AS avg_minutes,
            count(*) AS trips
     FROM (
       SELECT b.created_at, min(h.changed_at) AS first_pickup
       FROM bookings b
       JOIN booking_status_history h ON h.booking_id = b.id AND h.to_status = 'at_pickup'
       WHERE ${DAY_RANGE}
       GROUP BY b.id, b.created_at
     ) trips`,
    [date],
  );

  const byStatus = Object.fromEntries(BOOKING_STATUSES.map((s) => [s, 0])) as Record<BookingStatus, number>;
  for (const row of counts.rows) byStatus[row.status] = Number(row.n);

  const avg = pickup.rows[0]?.avg_minutes;
  return {
    date,
    timezone: SUMMARY_TIMEZONE,
    totalBookings: Object.values(byStatus).reduce((a, b) => a + b, 0),
    byStatus,
    averageMinutesToPickup: avg === null || avg === undefined ? null : Math.round(Number(avg) * 10) / 10,
    tripsReachedPickup: Number(pickup.rows[0]?.trips ?? 0),
  };
}
