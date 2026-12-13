import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import { closeDb, getAmbulanceRow, insertAmbulance, insertBooking, resetDb } from '../test/db.js';

const app = createApp({ publisher: new InMemoryQueue() });

// insertBooking() puts the pickup in Madhapur (17.4483, 78.3915).
const NEAR = { lat: 17.4501, lng: 78.393 }; // ~0.25 km away
const MID = { lat: 17.4401, lng: 78.3489 }; // ~4.6 km
const FAR = { lat: 17.3457, lng: 78.5522 }; // ~20 km

const assign = (id: string) => request(app).post(`/bookings/${id}/assign`);

beforeEach(resetDb);
afterAll(closeDb);

describe('POST /bookings/:id/assign', () => {
  it('assigns the nearest available ambulance and ignores busy ones', async () => {
    await insertAmbulance({ vehicleNumber: 'busy-nearest', ...NEAR, status: 'busy' });
    await insertAmbulance({ vehicleNumber: 'far', ...FAR });
    const mid = await insertAmbulance({ vehicleNumber: 'mid', ...MID });
    const bookingId = await insertBooking({ priority: 'normal' });

    const res = await assign(bookingId);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('assigned');
    expect(res.body.ambulance).toMatchObject({ id: mid, vehicleNumber: 'mid' });
  });

  it('gives a critical booking an ALS even when a BLS is closer', async () => {
    await insertAmbulance({ vehicleNumber: 'bls-near', type: 'BLS', ...NEAR });
    await insertAmbulance({ vehicleNumber: 'als-far', type: 'ALS', ...FAR });
    const bookingId = await insertBooking({ priority: 'critical' });

    const res = await assign(bookingId);

    expect(res.body.ambulance).toMatchObject({ vehicleNumber: 'als-far', type: 'ALS' });
  });

  it('falls back to the nearest BLS when no ALS is free for a critical booking', async () => {
    await insertAmbulance({ vehicleNumber: 'als-busy', type: 'ALS', ...NEAR, status: 'busy' });
    await insertAmbulance({ vehicleNumber: 'bls-far', type: 'BLS', ...FAR });
    await insertAmbulance({ vehicleNumber: 'bls-mid', type: 'BLS', ...MID });
    const bookingId = await insertBooking({ priority: 'critical' });

    const res = await assign(bookingId);

    expect(res.status).toBe(200);
    expect(res.body.ambulance).toMatchObject({ vehicleNumber: 'bls-mid', type: 'BLS' });
  });

  it.each(['urgent', 'normal'] as const)('gives a %s booking the nearest ambulance of any type', async (priority) => {
    await insertAmbulance({ vehicleNumber: 'als-far', type: 'ALS', ...FAR });
    await insertAmbulance({ vehicleNumber: 'bls-near', type: 'BLS', ...NEAR });
    const bookingId = await insertBooking({ priority });

    const res = await assign(bookingId);

    expect(res.body.ambulance.vehicleNumber).toBe('bls-near');
  });

  it('sets an ETA, marks the ambulance busy and records the change', async () => {
    const ambulanceId = await insertAmbulance({ ...MID });
    const bookingId = await insertBooking();

    const res = await assign(bookingId);

    // ~4.6 km straight line x 1.4 road factor at 25 km/h is about 16 minutes.
    expect(res.body.etaMinutes).toBeGreaterThanOrEqual(14);
    expect(res.body.etaMinutes).toBeLessThanOrEqual(18);
    expect((await getAmbulanceRow(ambulanceId)).status).toBe('busy');

    const detail = await request(app).get(`/bookings/${bookingId}`);
    expect(detail.body.history.at(-1)).toMatchObject({ fromStatus: 'requested', toStatus: 'assigned' });
  });

  it('returns 409 when no ambulance is available', async () => {
    await insertAmbulance({ status: 'busy' });
    const bookingId = await insertBooking();

    const res = await assign(bookingId);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('No ambulance is available');
    const detail = await request(app).get(`/bookings/${bookingId}`);
    expect(detail.body.status).toBe('requested');
  });

  it.each(['assigned', 'en_route', 'completed'] as const)(
    'returns 409 for a booking that is already %s',
    async (status) => {
      const busy = await insertAmbulance({ status: 'busy' });
      await insertAmbulance();
      const bookingId = await insertBooking({ status, ambulanceId: busy });

      const res = await assign(bookingId);

      expect(res.status).toBe(409);
      expect(res.body.details).toMatchObject({ currentStatus: status });
    },
  );

  it('returns 409 for a cancelled booking', async () => {
    await insertAmbulance();
    const bookingId = await insertBooking({ status: 'cancelled' });

    expect((await assign(bookingId)).status).toBe(409);
  });

  it('returns 404 for an unknown booking', async () => {
    await insertAmbulance();
    const res = await assign('7c9e6679-7425-40de-944b-e07fc1f90ae7');
    expect(res.status).toBe(404);
  });

  it('returns 400 for an id that is not a UUID', async () => {
    expect((await assign('abc')).status).toBe(400);
  });
});
