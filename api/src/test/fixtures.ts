import type { Booking } from '../services/bookings.js';
import type { BookingEvent } from '../queue/types.js';

export function sampleBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'ab12cd34-0000-4000-8000-000000000001',
    patientName: 'Asha Rao',
    phone: '9876543210',
    pickup: { lat: 17.4483, lng: 78.3915 },
    destinationHospital: 'Hitec City General Hospital',
    priority: 'critical',
    status: 'assigned',
    allowedNext: ['en_route', 'cancelled'],
    ambulance: { id: 'amb-1', vehicleNumber: 'TS09 EA 1101', type: 'ALS' },
    etaMinutes: 12,
    createdAt: new Date('2026-12-13T08:00:00Z'),
    updatedAt: new Date('2026-12-13T08:01:00Z'),
    ...overrides,
  };
}

export function sampleEvent(overrides: Partial<BookingEvent> = {}): BookingEvent {
  return {
    id: 'evt-1',
    type: 'booking.assigned',
    occurredAt: '2026-12-13T08:01:00.000Z',
    booking: {
      id: 'ab12cd34-0000-4000-8000-000000000001',
      patientName: 'Asha Rao',
      phone: '9876543210',
      destinationHospital: 'Hitec City General Hospital',
      ambulance: { vehicleNumber: 'TS09 EA 1101', type: 'ALS' },
      etaMinutes: 12,
    },
    ...overrides,
  };
}
