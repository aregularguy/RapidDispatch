import { Router } from 'express';
import { z } from 'zod';
import type { BookingEvents } from '../events/booking-events.js';
import { validate } from '../http/validate.js';
import { BOOKING_STATUSES } from '../domain/status.js';
import { assignAmbulance } from '../services/assignments.js';
import { createBooking, getBookingWithHistory, listBookings } from '../services/bookings.js';
import { changeBookingStatus } from '../services/status-changes.js';

const PRIORITIES = ['critical', 'urgent', 'normal'] as const;

/** Rough box around Greater Hyderabad. Pickups outside it are rejected: this service covers one city. */
export const HYDERABAD_BOUNDS = { minLat: 17.2, maxLat: 17.7, minLng: 78.2, maxLng: 78.7 } as const;

const OUTSIDE_CITY = 'Pickup must be inside Hyderabad';

/** No line breaks or other control characters: these values end up in SMS text and logs. */
const NO_CONTROL_CHARS = /^[^\p{Cc}]*$/u;

const createBookingBody = z.object({
  patientName: z
    .string({ error: 'Patient name is required' })
    .trim()
    .min(1, 'Patient name is required')
    .max(100, 'Patient name is too long')
    .regex(NO_CONTROL_CHARS, 'Patient name cannot contain line breaks or control characters'),
  // Accepts "9876543210", "+91 98765 43210" or "98765-43210"; stores the 10 digits.
  phone: z
    .string({ error: 'Phone number is required' })
    .transform((s) => s.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'))
    .transform((s) => s.slice(-10)),
  pickup: z.object(
    {
      lat: z
        .number({ error: 'Pickup latitude must be a number' })
        .min(HYDERABAD_BOUNDS.minLat, OUTSIDE_CITY)
        .max(HYDERABAD_BOUNDS.maxLat, OUTSIDE_CITY),
      lng: z
        .number({ error: 'Pickup longitude must be a number' })
        .min(HYDERABAD_BOUNDS.minLng, OUTSIDE_CITY)
        .max(HYDERABAD_BOUNDS.maxLng, OUTSIDE_CITY),
    },
    { error: 'Pickup location is required' },
  ),
  destinationHospital: z
    .string({ error: 'Destination hospital is required' })
    .trim()
    .min(1, 'Destination hospital is required')
    .max(120, 'Destination hospital name is too long')
    .regex(NO_CONTROL_CHARS, 'Destination hospital cannot contain line breaks or control characters'),
  priority: z.enum(PRIORITIES, { error: 'Priority must be critical, urgent or normal' }),
});

const listBookingsQuery = z.object({
  // A comma-separated list (?status=requested,assigned), repeated parameters (?status=a&status=b), or both.
  status: z
    .union([z.string(), z.array(z.string())], { error: 'Status must be a comma-separated list of statuses' })
    .optional()
    .transform((v) => {
      const parts = (Array.isArray(v) ? v : v ? [v] : []).flatMap((s) => s.split(',')).map((s) => s.trim());
      const list = parts.filter(Boolean);
      return list.length > 0 ? list : undefined;
    })
    .pipe(z.array(z.enum(BOOKING_STATUSES)).optional()),
  priority: z.enum(PRIORITIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const bookingIdParams = z.object({ id: z.uuid('Booking id must be a UUID') });

// The target is required: if two dispatchers both press "next", the second request names a status the
// booking is already in and gets a 409, instead of silently skipping a step.
const changeStatusBody = z.object(
  { status: z.enum(BOOKING_STATUSES, { error: 'Status must be one of: ' + BOOKING_STATUSES.join(', ') }) },
  { error: 'Body must be JSON like { "status": "en_route" }' },
);

export function createBookingsRouter(events: BookingEvents) {
  const router = Router();

  router.post('/', async (req, res) => {
    const input = validate(createBookingBody, req.body);
    const booking = await createBooking(input);
    res.status(201).location(`/bookings/${booking.id}`).json(booking);
  });

  router.get('/', async (req, res) => {
    const query = validate(listBookingsQuery, req.query);
    res.json(await listBookings({ statuses: query.status, priority: query.priority, page: query.page, limit: query.limit }));
  });

  router.get('/:id', async (req, res) => {
    const { id } = validate(bookingIdParams, req.params);
    res.json(await getBookingWithHistory(id));
  });

  router.post('/:id/assign', async (req, res) => {
    const { id } = validate(bookingIdParams, req.params);
    res.json(await assignAmbulance(id, events));
  });

  router.patch('/:id/status', async (req, res) => {
    const { id } = validate(bookingIdParams, req.params);
    const { status } = validate(changeStatusBody, req.body);
    res.json(await changeBookingStatus(id, status, events));
  });

  return router;
}
