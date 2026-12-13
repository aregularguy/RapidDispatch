/**
 * "Two dispatchers may click assign at the same moment. Make sure one ambulance can never be
 * assigned to two bookings." These tests fire real HTTP requests in parallel at the same
 * database, so Postgres row locks, not test ordering, decide who wins.
 */
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import { pool } from '../db/pool.js';
import { activeBookingsPerAmbulance, closeDb, getAmbulanceRow, insertAmbulance, insertBooking, resetDb } from '../test/db.js';

const app = createApp({ publisher: new InMemoryQueue() });
const assign = (id: string) => request(app).post(`/bookings/${id}/assign`);

beforeEach(resetDb);
afterAll(closeDb);

describe('simultaneous assigns', () => {
  it('10 bookings racing for 3 ambulances: exactly 3 win, each with a different ambulance', async () => {
    const ambulances = await Promise.all([
      insertAmbulance({ type: 'ALS' }),
      insertAmbulance({ type: 'ALS', lat: 17.45, lng: 78.4 }),
      insertAmbulance({ type: 'BLS', lat: 17.44, lng: 78.38 }),
    ]);
    const bookings: string[] = [];
    for (let i = 0; i < 10; i++) bookings.push(await insertBooking({ priority: 'critical' }));

    const results = await Promise.all(bookings.map(assign));

    const winners = results.filter((r) => r.status === 200);
    const losers = results.filter((r) => r.status === 409);
    expect(winners).toHaveLength(3);
    expect(losers).toHaveLength(7);
    for (const r of losers) expect(r.body.error).toBe('No ambulance is available');

    const assignedAmbulances = winners.map((r) => r.body.ambulance.id).sort();
    expect(assignedAmbulances).toEqual([...ambulances].sort());

    expect(await activeBookingsPerAmbulance()).toEqual([1, 1, 1]);
    for (const id of ambulances) expect((await getAmbulanceRow(id)).status).toBe('busy');
  });

  it('two bookings racing for the last ambulance: one wins, one gets 409', async () => {
    const ambulanceId = await insertAmbulance();
    const a = await insertBooking();
    const b = await insertBooking();

    const statuses = (await Promise.all([assign(a), assign(b)])).map((r) => r.status).sort();

    expect(statuses).toEqual([200, 409]);
    expect(await activeBookingsPerAmbulance()).toEqual([1]);
    expect((await getAmbulanceRow(ambulanceId)).status).toBe('busy');
  });

  it('the same booking assigned twice at once: one wins, the other sees it is already assigned', async () => {
    await insertAmbulance();
    await insertAmbulance({ lat: 17.45, lng: 78.4 });
    const bookingId = await insertBooking();

    const results = await Promise.all([assign(bookingId), assign(bookingId)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const loser = results.find((r) => r.status === 409);
    expect(loser?.body.details).toMatchObject({ currentStatus: 'assigned' });
    // Only one ambulance was taken; the other is still free.
    const free = await request(app).get('/ambulances?status=available');
    expect(free.body.data).toHaveLength(1);
  });
});

describe('database backstop', () => {
  it('rejects a second active booking for the same ambulance even if application code tried it', async () => {
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    await insertBooking({ status: 'en_route', ambulanceId });

    await expect(
      pool.query(
        `INSERT INTO bookings (patient_name, phone, pickup_lat, pickup_lng, destination_hospital, priority, status, ambulance_id)
         VALUES ('Second', '9876500000', 17.44, 78.39, 'X', 'normal', 'assigned', $1)`,
        [ambulanceId],
      ),
    ).rejects.toMatchObject({ code: '23505', constraint: 'bookings_one_active_per_ambulance' });
  });

  it('still allows the ambulance on any number of finished bookings', async () => {
    const ambulanceId = await insertAmbulance();
    await insertBooking({ status: 'completed', ambulanceId });
    await insertBooking({ status: 'completed', ambulanceId });
    await insertBooking({ status: 'cancelled', ambulanceId });
    await insertBooking({ status: 'assigned', ambulanceId });

    expect(await activeBookingsPerAmbulance()).toEqual([1]);
  });
});
