import { randomUUID } from 'node:crypto';
import type { Booking } from '../services/bookings.js';
import type { BookingEvent, BookingEventType, EventPublisher } from '../queue/types.js';

/** Builds a queue event from a committed booking. Pickup coordinates stay out: the SMS doesn't need them. */
export function toBookingEvent(type: BookingEventType, booking: Booking): BookingEvent {
  return {
    id: randomUUID(),
    type,
    occurredAt: new Date().toISOString(),
    booking: {
      id: booking.id,
      patientName: booking.patientName,
      phone: booking.phone,
      destinationHospital: booking.destinationHospital,
      ambulance: booking.ambulance
        ? { vehicleNumber: booking.ambulance.vehicleNumber, type: booking.ambulance.type }
        : null,
      etaMinutes: booking.etaMinutes,
    },
  };
}

/** What the services use to announce a change. It never throws: see publishSafely below. */
export type BookingEvents = { emit(type: BookingEventType, booking: Booking): Promise<void> };

/**
 * Wraps a publisher for use after a transaction has committed. If the queue is down, the booking
 * change is already saved and is the source of truth, so we log the failure instead of failing the
 * request. The patient misses one SMS; a transactional outbox would close that gap (see README).
 */
export function createBookingEvents(
  publisher: EventPublisher,
  onError: (err: unknown, event: BookingEvent) => void = (err, event) =>
    console.error(`Failed to publish ${event.type} for booking ${event.booking.id}:`, err),
): BookingEvents {
  return {
    async emit(type, booking) {
      const event = toBookingEvent(type, booking);
      try {
        await publisher.publish(event);
      } catch (err) {
        onError(err, event);
      }
    },
  };
}
