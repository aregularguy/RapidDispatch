import { withTransaction } from '../db/tx.js';
import type { BookingEvents } from '../events/booking-events.js';
import { isUniqueViolation } from '../db/errors.js';
import { rankAmbulances } from '../domain/dispatch.js';
import type { AmbulanceType, Priority } from '../domain/dispatch.js';
import { estimateEtaMinutes } from '../domain/geo.js';
import { allowedNext } from '../domain/status.js';
import type { BookingStatus } from '../domain/status.js';
import { HttpError } from '../http/errors.js';
import { findBooking } from './bookings.js';
import type { Booking } from './bookings.js';

const NO_AMBULANCE = 'No ambulance is available';

/**
 * Assigns the best available ambulance to a requested booking.
 *
 * Safe when several dispatchers assign at once:
 * 1. The booking row is locked (FOR UPDATE), so a second assign of the same booking waits,
 *    then sees it is no longer `requested` and gets a 409.
 * 2. An ambulance is claimed with a conditional UPDATE (`... AND status = 'available'`). If another
 *    transaction is claiming the same ambulance, Postgres makes this UPDATE wait for it and then
 *    re-checks the condition, which is now false. Zero rows back means "taken", so we try the next.
 * 3. The bookings_one_active_per_ambulance unique index is the last line of defence.
 *
 * After the commit (never inside the transaction) it publishes booking.assigned.
 */
export async function assignAmbulance(bookingId: string, events: BookingEvents): Promise<Booking> {
  const assigned = await withTransaction(async (client): Promise<Booking> => {
    const locked = await client.query<{
      status: BookingStatus;
      priority: Priority;
      pickup_lat: number;
      pickup_lng: number;
    }>('SELECT status, priority, pickup_lat, pickup_lng FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);

    const booking = locked.rows[0];
    if (!booking) throw new HttpError(404, `Booking ${bookingId} not found`);
    if (booking.status !== 'requested') {
      throw new HttpError(409, `Only requested bookings can be assigned; this one is ${booking.status}`, {
        currentStatus: booking.status,
        allowed: allowedNext(booking.status),
      });
    }

    const available = await client.query<{ id: string; type: AmbulanceType; lat: number; lng: number }>(
      `SELECT id, type, lat, lng FROM ambulances WHERE status = 'available'`,
    );
    const candidates = rankAmbulances(
      { priority: booking.priority, pickup: { lat: booking.pickup_lat, lng: booking.pickup_lng } },
      available.rows,
    );

    for (const candidate of candidates) {
      const claimed = await client.query(
        `UPDATE ambulances SET status = 'busy', updated_at = now()
         WHERE id = $1 AND status = 'available'
         RETURNING id`,
        [candidate.id],
      );
      if (claimed.rowCount === 0) continue; // someone else took it first

      try {
        await client.query(
          `UPDATE bookings
           SET status = 'assigned', ambulance_id = $2, eta_minutes = $3, updated_at = now()
           WHERE id = $1`,
          [bookingId, candidate.id, estimateEtaMinutes(candidate.distanceKm)],
        );
      } catch (err) {
        if (isUniqueViolation(err, 'bookings_one_active_per_ambulance')) {
          throw new HttpError(409, 'That ambulance was just assigned to another booking; try again');
        }
        throw err;
      }

      await client.query(
        `INSERT INTO booking_status_history (booking_id, from_status, to_status) VALUES ($1, 'requested', 'assigned')`,
        [bookingId],
      );
      // Read the result inside the transaction, so the response and the event describe exactly this
      // assignment, even if another dispatcher changes the booking right after we commit.
      const result = await findBooking(bookingId, client);
      if (!result) throw new Error(`Booking ${bookingId} vanished during assignment`);
      return result;
    }

    throw new HttpError(409, NO_AMBULANCE);
  });

  await events.emit('booking.assigned', assigned);
  return assigned;
}
