import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import type { BookingStatus } from '../domain/status.js';
import { closeDb, getAmbulanceRow, insertAmbulance, insertBooking, resetDb } from '../test/db.js';

const app = createApp({ publisher: new InMemoryQueue() });

const PICKUP = { lat: 17.4483, lng: 78.3915 }; // where insertBooking() puts the patient
const BASE = { lat: 17.4401, lng: 78.3489 }; // where the ambulance starts

const moveTo = (id: string, status: unknown) => request(app).patch(`/bookings/${id}/status`).send({ status });

/** A booking at `status` with a busy ambulance on it (or none while still requested). */
async function bookingAt(status: BookingStatus) {
  const needsAmbulance = status !== 'requested' && status !== 'cancelled';
  const ambulanceId = await insertAmbulance({ ...BASE, status: needsAmbulance ? 'busy' : 'available' });
  const bookingId = await insertBooking({ status, ambulanceId: needsAmbulance ? ambulanceId : null });
  return { bookingId, ambulanceId };
}

beforeEach(resetDb);
afterAll(closeDb);

describe('PATCH /bookings/:id/status: allowed moves', () => {
  it('takes a booking all the way to completed and frees the ambulance', async () => {
    const ambulanceId = await insertAmbulance({ ...BASE });
    // Created through the API (not insertBooking) so the history starts with its 'requested' row.
    const created = await request(app).post('/bookings').send({
      patientName: 'Full Trip',
      phone: '9876543210',
      pickup: PICKUP,
      destinationHospital: 'Test Hospital',
      priority: 'urgent',
    });
    const bookingId: string = created.body.id;
    expect((await request(app).post(`/bookings/${bookingId}/assign`)).status).toBe(200);

    for (const status of ['en_route', 'at_pickup', 'to_hospital', 'completed'] as const) {
      const res = await moveTo(bookingId, status);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(status);
    }

    expect((await getAmbulanceRow(ambulanceId)).status).toBe('available');

    const detail = await request(app).get(`/bookings/${bookingId}`);
    expect(detail.body.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'requested',
      'assigned',
      'en_route',
      'at_pickup',
      'to_hospital',
      'completed',
    ]);
    expect(detail.body.history[5]).toMatchObject({ fromStatus: 'to_hospital', toStatus: 'completed' });
  });

  it('keeps the ambulance busy while the trip is in progress', async () => {
    const { bookingId, ambulanceId } = await bookingAt('assigned');
    await moveTo(bookingId, 'en_route');
    expect((await getAmbulanceRow(ambulanceId)).status).toBe('busy');
  });

  it('moves the ambulance to the pickup point when it arrives', async () => {
    const { bookingId, ambulanceId } = await bookingAt('en_route');

    await moveTo(bookingId, 'at_pickup');

    expect(await getAmbulanceRow(ambulanceId)).toMatchObject(PICKUP);
  });

  it('cancels a requested booking that has no ambulance', async () => {
    const { bookingId } = await bookingAt('requested');

    const res = await moveTo(bookingId, 'cancelled');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'cancelled', ambulance: null });
  });

  it.each(['assigned', 'en_route', 'at_pickup'] as const)('cancels from %s and frees the ambulance', async (status) => {
    const { bookingId, ambulanceId } = await bookingAt(status);

    const res = await moveTo(bookingId, 'cancelled');

    expect(res.status).toBe(200);
    expect((await getAmbulanceRow(ambulanceId)).status).toBe('available');
  });

  it('lets a freed ambulance be assigned to the next booking', async () => {
    const { bookingId, ambulanceId } = await bookingAt('to_hospital');
    await moveTo(bookingId, 'completed');
    const next = await insertBooking();

    const res = await request(app).post(`/bookings/${next}/assign`);

    expect(res.status).toBe(200);
    expect(res.body.ambulance.id).toBe(ambulanceId);
  });
});

describe('PATCH /bookings/:id/status: rejected moves (409)', () => {
  it.each([
    ['cancel once on the way to hospital', 'to_hospital', 'cancelled'],
    ['skip a step', 'assigned', 'at_pickup'],
    ['go backwards', 'at_pickup', 'en_route'],
    ['stay in place', 'en_route', 'en_route'],
    ['leave completed', 'completed', 'cancelled'],
    ['reopen a cancelled booking', 'cancelled', 'requested'],
  ] as const)('refuses to %s (%s -> %s)', async (_label, from, to) => {
    const { bookingId } = await bookingAt(from);

    const res = await moveTo(bookingId, to);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe(`Cannot move a booking from ${from} to ${to}`);
    expect(res.body.details.currentStatus).toBe(from);
  });

  it('says which moves are allowed', async () => {
    const { bookingId } = await bookingAt('assigned');

    const res = await moveTo(bookingId, 'completed');

    expect(res.body.details).toEqual({ currentStatus: 'assigned', allowed: ['en_route', 'cancelled'] });
  });

  it('does not assign through PATCH; that needs POST /assign', async () => {
    const { bookingId } = await bookingAt('requested');

    const res = await moveTo(bookingId, 'assigned');

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/POST \/bookings\/:id\/assign/);
  });

  it('rejects a double click: the same move sent twice only happens once', async () => {
    const { bookingId } = await bookingAt('assigned');

    const first = await moveTo(bookingId, 'en_route');
    const second = await moveTo(bookingId, 'en_route');

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    const detail = await request(app).get(`/bookings/${bookingId}`);
    // insertBooking() writes no history, so the only row is the one en_route move.
    expect(detail.body.history).toHaveLength(1);
  });

  it('leaves the booking and ambulance unchanged after a rejected move', async () => {
    const { bookingId, ambulanceId } = await bookingAt('to_hospital');

    await moveTo(bookingId, 'cancelled');

    const detail = await request(app).get(`/bookings/${bookingId}`);
    expect(detail.body.status).toBe('to_hospital');
    expect((await getAmbulanceRow(ambulanceId)).status).toBe('busy');
  });
});

describe('PATCH /bookings/:id/status: bad requests', () => {
  it('returns 400 for an unknown status', async () => {
    const { bookingId } = await bookingAt('assigned');
    const res = await moveTo(bookingId, 'flying');
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('status');
  });

  it('returns 400 when the body has no status', async () => {
    const { bookingId } = await bookingAt('assigned');
    const res = await request(app).patch(`/bookings/${bookingId}/status`).send({});
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown booking', async () => {
    const res = await moveTo('7c9e6679-7425-40de-944b-e07fc1f90ae7', 'cancelled');
    expect(res.status).toBe(404);
  });

  it('returns 400 for an id that is not a UUID', async () => {
    expect((await moveTo('abc', 'cancelled')).status).toBe(400);
  });
});
