export const BOOKING_STATUSES = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
  'cancelled',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * The only moves a booking may make. The first entry is the forward step; `cancelled` is allowed
 * until the patient is on the way to hospital. Anything not listed here is rejected with a 409.
 * To add or change a rule, change this table (and its test).
 */
const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  requested: ['assigned', 'cancelled'],
  assigned: ['en_route', 'cancelled'],
  en_route: ['at_pickup', 'cancelled'],
  at_pickup: ['to_hospital', 'cancelled'],
  to_hospital: ['completed'],
  completed: [],
  cancelled: [],
};

/** Statuses during which an ambulance is committed to the booking. */
export const ACTIVE_STATUSES: readonly BookingStatus[] = ['assigned', 'en_route', 'at_pickup', 'to_hospital'];

export function allowedNext(from: BookingStatus): readonly BookingStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The forward step from `from`, or null when the booking is finished. Never `cancelled`. */
export function nextStatus(from: BookingStatus): BookingStatus | null {
  return TRANSITIONS[from].find((s) => s !== 'cancelled') ?? null;
}

/** Must match the WHERE clause of the `bookings_one_active_per_ambulance` index. */
export function isActive(status: BookingStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}
