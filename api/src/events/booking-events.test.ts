import { describe, expect, it } from 'vitest';
import { sampleBooking } from '../test/fixtures.js';
import { toBookingEvent } from './booking-events.js';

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
