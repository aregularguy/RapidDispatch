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

/** How long a request waits for the queue before giving up on the event. */
export const DEFAULT_PUBLISH_TIMEOUT_MS = 3000;

export type BookingEventsOptions = {
  onError?: (err: unknown, event: BookingEvent) => void;
  timeoutMs?: number;
};

/**
 * Wraps a publisher for use after a transaction has committed. The booking change is already saved
 * and is the source of truth, so a failing or hanging queue must not fail (or stall) the request:
 * the publish is abandoned after `timeoutMs` and the problem is logged. The patient misses one SMS;
 * a transactional outbox would close that gap (see README).
 */
export function createBookingEvents(publisher: EventPublisher, options: BookingEventsOptions = {}): BookingEvents {
  const timeoutMs = options.timeoutMs ?? DEFAULT_PUBLISH_TIMEOUT_MS;
  const onError =
    options.onError ??
    ((err: unknown, event: BookingEvent) =>
      console.error(`Failed to publish ${event.type} for booking ${event.booking.id}:`, err));

  return {
    async emit(type, booking) {
      const event = toBookingEvent(type, booking);
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Publishing timed out after ${timeoutMs} ms`)), timeoutMs);
      });
      try {
        await Promise.race([publisher.publish(event), timeout]);
      } catch (err) {
        onError(err, event);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
