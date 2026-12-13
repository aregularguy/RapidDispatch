import { z } from 'zod';
import type { BookingEvent } from './types.js';

/** The shape a queue message must have. Anything else is rejected before the SMS handler sees it. */
const bookingEventSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['booking.assigned', 'booking.completed']),
  occurredAt: z.string(),
  booking: z.object({
    id: z.string().min(1),
    patientName: z.string(),
    phone: z.string(),
    destinationHospital: z.string(),
    ambulance: z.object({ vehicleNumber: z.string(), type: z.enum(['BLS', 'ALS']) }).nullable(),
    etaMinutes: z.number().nullable(),
  }),
});

/** Parses a raw SQS message body. Throws on bad JSON or a wrong shape, so the message is retried/dead-lettered. */
export function parseBookingEvent(body: string | undefined): BookingEvent {
  let json: unknown;
  try {
    json = JSON.parse(body ?? '');
  } catch {
    throw new Error('Invalid booking event: message body is not JSON');
  }
  const result = bookingEventSchema.safeParse(json);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new Error(`Invalid booking event: ${problems}`);
  }
  return result.data;
}
