import { describe, expect, it } from 'vitest';
import { sampleBooking } from '../test/fixtures.js';
import { createBookingEvents, toBookingEvent } from './booking-events.js';

describe('toBookingEvent', () => {
  it('copies what the SMS needs and nothing about location', () => {
    const event = toBookingEvent('booking.assigned', sampleBooking());

    expect(event.type).toBe('booking.assigned');
    expect(event.booking).toEqual({
      id: 'ab12cd34-0000-4000-8000-000000000001',
      patientName: 'Asha Rao',
      phone: '9876543210',
      destinationHospital: 'Hitec City General Hospital',
      ambulance: { vehicleNumber: 'TS09 EA 1101', type: 'ALS' },
      etaMinutes: 12,
    });
  });

  it('gives every event its own id and a timestamp', () => {
    const a = toBookingEvent('booking.completed', sampleBooking());
    const b = toBookingEvent('booking.completed', sampleBooking());

    expect(a.id).not.toBe(b.id);
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Number.isNaN(Date.parse(a.occurredAt))).toBe(false);
  });

  it('handles a booking with no ambulance', () => {
    expect(toBookingEvent('booking.completed', sampleBooking({ ambulance: null })).booking.ambulance).toBeNull();
  });
});

describe('createBookingEvents', () => {
  it('gives up on a publish that never finishes, logs it and returns', async () => {
    const hung = { publish: () => new Promise<void>(() => {}) };
    const errors: unknown[] = [];
    const events = createBookingEvents(hung, { timeoutMs: 50, onError: (err) => errors.push(err) });

    const started = Date.now();
    await events.emit('booking.assigned', sampleBooking());

    expect(Date.now() - started).toBeLessThan(1000);
    expect(String(errors[0])).toMatch(/timed out after 50 ms/);
  });

  it('reports a publisher error instead of throwing', async () => {
    const broken = { publish: async () => { throw new Error('queue down'); } };
    const errors: unknown[] = [];
    const events = createBookingEvents(broken, { onError: (err) => errors.push(err) });

    await expect(events.emit('booking.completed', sampleBooking())).resolves.toBeUndefined();
    expect(String(errors[0])).toMatch(/queue down/);
  });
});
