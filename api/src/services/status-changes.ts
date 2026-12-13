import { withTransaction } from '../db/tx.js';
import type { BookingEvents } from '../events/booking-events.js';
import { allowedNext, canTransition } from '../domain/status.js';
import type { BookingStatus } from '../domain/status.js';
import { HttpError } from '../http/errors.js';
import { findBooking } from './bookings.js';
import type { Booking } from './bookings.js';

/**
 * Moves a booking to `to` if the transition table allows it, otherwise 409.
 * Side effects, in the same transaction:
 * - at_pickup: the ambulance is now where the patient is, so its location becomes the pickup point.
 * - completed / cancelled: the ambulance (if any) becomes available again.
 * After the commit, a completed trip publishes booking.completed.
 */
export async function changeBookingStatus(
  bookingId: string,
  to: BookingStatus,
  events: BookingEvents,
): Promise<Booking> {
  const updated = await withTransaction(async (client): Promise<Booking> => {
    const locked = await client.query<{
      status: BookingStatus;
      ambulance_id: string | null;
      pickup_lat: number;
      pickup_lng: number;
    }>('SELECT status, ambulance_id, pickup_lat, pickup_lng FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);

    const booking = locked.rows[0];
    if (!booking) throw new HttpError(404, `Booking ${bookingId} not found`);

    const from = booking.status;
    const details = { currentStatus: from, allowed: allowedNext(from) };

    if (to === 'assigned') {
      throw new HttpError(409, 'Use POST /bookings/:id/assign to assign an ambulance', details);
    }
    if (!canTransition(from, to)) {
      throw new HttpError(409, `Cannot move a booking from ${from} to ${to}`, details);
    }

    await client.query('UPDATE bookings SET status = $2, updated_at = now() WHERE id = $1', [bookingId, to]);
    await client.query(
      'INSERT INTO booking_status_history (booking_id, from_status, to_status) VALUES ($1, $2, $3)',
      [bookingId, from, to],
    );

    if (booking.ambulance_id && to === 'at_pickup') {
      await client.query('UPDATE ambulances SET lat = $2, lng = $3, updated_at = now() WHERE id = $1', [
        booking.ambulance_id,
        booking.pickup_lat,
        booking.pickup_lng,
      ]);
    }

    if (booking.ambulance_id && (to === 'completed' || to === 'cancelled')) {
      await client.query(`UPDATE ambulances SET status = 'available', updated_at = now() WHERE id = $1`, [
        booking.ambulance_id,
      ]);
    }

    // Read inside the transaction so the response and the event describe exactly this change.
    const result = await findBooking(bookingId, client);
    if (!result) throw new Error(`Booking ${bookingId} vanished during a status change`);
    return result;
  });


  if (to === 'completed') await events.emit('booking.completed', updated);
  return updated;
}
