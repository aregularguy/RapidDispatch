import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import type { BookingEvent, EventPublisher } from '../queue/types.js';
import { closeDb, insertAmbulance, insertBooking, resetDb } from '../test/db.js';

let queue: InMemoryQueue;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDb();
  queue = new InMemoryQueue({ record: true });
  app = createApp({ publisher: queue });
});
afterAll(closeDb);

const assign = (id: string) => request(app).post(`/bookings/${id}/assign`);
const moveTo = (id: string, status: string) => request(app).patch(`/bookings/${id}/status`).send({ status });

describe('booking events', () => {
  it('publishes booking.assigned with the ambulance and ETA after an assign', async () => {
    await insertAmbulance({ vehicleNumber: 'TS09 EA 1101', type: 'ALS', lat: 17.4401, lng: 78.3489 });
    const bookingId = await insertBooking({ priority: 'critical', patientName: 'Asha Rao' });

    await assign(bookingId);

    expect(queue.published).toHaveLength(1);
    expect(queue.published[0]).toMatchObject({
      type: 'booking.assigned',
      booking: {
        id: bookingId,
        patientName: 'Asha Rao',
        ambulance: { vehicleNumber: 'TS09 EA 1101', type: 'ALS' },
        etaMinutes: expect.any(Number),
      },
    });
  });

  it('publishes booking.completed when the trip completes', async () => {
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    const bookingId = await insertBooking({ status: 'to_hospital', ambulanceId });

    await moveTo(bookingId, 'completed');

    expect(queue.published.map((e) => e.type)).toEqual(['booking.completed']);
    expect(queue.published[0]?.booking.id).toBe(bookingId);
  });

  it('publishes exactly two events over a whole trip: assigned and completed', async () => {
    await insertAmbulance();
    const bookingId = await insertBooking();

    await assign(bookingId);
    for (const status of ['en_route', 'at_pickup', 'to_hospital', 'completed']) await moveTo(bookingId, status);

    expect(queue.published.map((e) => e.type)).toEqual(['booking.assigned', 'booking.completed']);
  });

  it('publishes nothing for a cancellation', async () => {
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    const bookingId = await insertBooking({ status: 'en_route', ambulanceId });

    await moveTo(bookingId, 'cancelled');

    expect(queue.published).toEqual([]);
  });

  it('publishes nothing when the request is rejected', async () => {
    await insertAmbulance({ status: 'busy' });
    const waiting = await insertBooking();
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    const moving = await insertBooking({ status: 'assigned', ambulanceId });

    expect((await assign(waiting)).status).toBe(409); // no ambulance free
    expect((await moveTo(moving, 'completed')).status).toBe(409); // skips steps

    expect(queue.published).toEqual([]);
  });

  it('delivers the event to a running consumer', async () => {
    const received: BookingEvent[] = [];
    queue.start(async (event) => {
      received.push(event);
    });
    await insertAmbulance();
    const bookingId = await insertBooking();

    await assign(bookingId);

    await expect.poll(() => received.map((e) => e.type)).toEqual(['booking.assigned']);
  });
});

describe('when the queue is down', () => {
  it('still returns 200 and keeps the change; the booking is the source of truth', async () => {
    const broken: EventPublisher = {
      publish: async () => {
        throw new Error('queue unreachable');
      },
    };
    const brokenApp = createApp({ publisher: broken, onPublishError: () => {} });
    await insertAmbulance();
    const bookingId = await insertBooking();

    const res = await request(brokenApp).post(`/bookings/${bookingId}/assign`);

    expect(res.status).toBe(200);
    const saved = await request(brokenApp).get(`/bookings/${bookingId}`);
    expect(saved.body.status).toBe('assigned');
  });
});
