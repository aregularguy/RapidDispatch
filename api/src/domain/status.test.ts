import { describe, expect, it } from 'vitest';
import { BOOKING_STATUSES, allowedNext, canTransition, isActive, nextStatus } from './status.js';
import type { BookingStatus } from './status.js';

// The only legal moves, straight from the brief. Everything not listed here must be rejected.
const LEGAL: ReadonlyArray<[BookingStatus, BookingStatus]> = [
  ['requested', 'assigned'],
  ['assigned', 'en_route'],
  ['en_route', 'at_pickup'],
  ['at_pickup', 'to_hospital'],
  ['to_hospital', 'completed'],
  ['requested', 'cancelled'],
  ['assigned', 'cancelled'],
  ['en_route', 'cancelled'],
  ['at_pickup', 'cancelled'],
];

const isLegal = (from: BookingStatus, to: BookingStatus) =>
  LEGAL.some(([f, t]) => f === from && t === to);

describe('canTransition', () => {
  it.each(LEGAL)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  // Every other pair of the 7 x 7 grid: skipping steps, going backwards, staying put,
  // cancelling too late, and leaving a finished booking.
  const illegal = BOOKING_STATUSES.flatMap((from) =>
    BOOKING_STATUSES.filter((to) => !isLegal(from, to)).map((to) => [from, to] as const),
  );

  it.each(illegal)('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  it('checks all 49 pairs', () => {
    expect(LEGAL.length + illegal.length).toBe(49);
  });

  it('cannot cancel once the patient is on the way to hospital', () => {
    expect(canTransition('to_hospital', 'cancelled')).toBe(false);
  });

  it('cannot skip from requested straight to en_route', () => {
    expect(canTransition('requested', 'en_route')).toBe(false);
  });
});

describe('allowedNext', () => {
  it('lists the forward step and cancel while cancelling is allowed', () => {
    expect(allowedNext('requested')).toEqual(['assigned', 'cancelled']);
    expect(allowedNext('at_pickup')).toEqual(['to_hospital', 'cancelled']);
  });

  it('only allows completing from to_hospital', () => {
    expect(allowedNext('to_hospital')).toEqual(['completed']);
  });

  it('allows nothing after completed or cancelled', () => {
    expect(allowedNext('completed')).toEqual([]);
    expect(allowedNext('cancelled')).toEqual([]);
  });
});

describe('nextStatus', () => {
  it('returns the forward step, never cancelled', () => {
    expect(nextStatus('requested')).toBe('assigned');
    expect(nextStatus('assigned')).toBe('en_route');
    expect(nextStatus('en_route')).toBe('at_pickup');
    expect(nextStatus('at_pickup')).toBe('to_hospital');
    expect(nextStatus('to_hospital')).toBe('completed');
  });

  it('returns null for finished bookings', () => {
    expect(nextStatus('completed')).toBeNull();
    expect(nextStatus('cancelled')).toBeNull();
  });
});

describe('isActive', () => {
  // Must match the WHERE clause of the bookings_one_active_per_ambulance index.
  it('is true exactly while an ambulance is committed to the booking', () => {
    const active = BOOKING_STATUSES.filter(isActive);
    expect(active).toEqual(['assigned', 'en_route', 'at_pickup', 'to_hospital']);
  });
});
