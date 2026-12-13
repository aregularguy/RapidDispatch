import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import { closeDb, insertAmbulance, insertBooking, resetDb } from '../test/db.js';

const app = createApp({ publisher: new InMemoryQueue() });

const validBooking = {
  patientName: 'Asha Rao',
  phone: '9876543210',
  pickup: { lat: 17.4483, lng: 78.3915 },
  destinationHospital: 'Hitec City General Hospital',
  priority: 'critical',
};

beforeEach(resetDb);
afterAll(closeDb);

describe('POST /bookings', () => {
  it('creates a requested booking with no ambulance', async () => {
    const res = await request(app).post('/bookings').send(validBooking);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/bookings/${res.body.id}`);
    expect(res.body).toMatchObject({
      patientName: 'Asha Rao',
      phone: '9876543210',
      pickup: { lat: 17.4483, lng: 78.3915 },
      destinationHospital: 'Hitec City General Hospital',
      priority: 'critical',
      status: 'requested',
      allowedNext: ['assigned', 'cancelled'],
      ambulance: null,
      etaMinutes: null,
    });
  });

  it('records the first status change in the history', async () => {
    const created = await request(app).post('/bookings').send(validBooking);
    const res = await request(app).get(`/bookings/${created.body.id}`);

    expect(res.body.history).toHaveLength(1);
    expect(res.body.history[0]).toMatchObject({ fromStatus: null, toStatus: 'requested' });
  });

  it('trims the name and normalises a phone written with +91, spaces and dashes', async () => {
    const res = await request(app)
      .post('/bookings')
      .send({ ...validBooking, patientName: '  Asha Rao  ', phone: '+91 98765-43210' });

    expect(res.status).toBe(201);
    expect(res.body.patientName).toBe('Asha Rao');
    expect(res.body.phone).toBe('9876543210');
  });

  it.each([
    ['missing name', { patientName: undefined }, 'patientName'],
    ['blank name', { patientName: '   ' }, 'patientName'],
    ['name over 100 characters', { patientName: 'x'.repeat(101) }, 'patientName'],
    ['phone with too few digits', { phone: '98765' }, 'phone'],
    ['phone not starting 6-9', { phone: '1234567890' }, 'phone'],
    ['pickup outside Hyderabad', { pickup: { lat: 19.076, lng: 72.8777 } }, 'pickup.lat'],
    ['pickup latitude as text', { pickup: { lat: '17.4', lng: 78.39 } }, 'pickup.lat'],
    ['missing pickup', { pickup: undefined }, 'pickup'],
    ['missing hospital', { destinationHospital: '' }, 'destinationHospital'],
    ['unknown priority', { priority: 'high' }, 'priority'],
    ['a line break in the hospital name', { destinationHospital: 'X\nSMS to ******0000: fake' }, 'destinationHospital'],
    ['a control character in the name', { patientName: 'Asha\u0007Rao' }, 'patientName'],
  ])('rejects %s with 400', async (_label, override, field) => {
    const res = await request(app)
      .post('/bookings')
      .send({ ...validBooking, ...override });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid request');
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ field })]));
  });

  it('lists every invalid field at once', async () => {
    const res = await request(app).post('/bookings').send({ priority: 'high' });

    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['patientName', 'phone', 'pickup', 'destinationHospital', 'priority']));
  });

  it('rejects a body that is not valid JSON with 400', async () => {
    const res = await request(app).post('/bookings').set('Content-Type', 'application/json').send('{"patientName": ');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Request body is not valid JSON' });
  });

  it('does not save anything when validation fails', async () => {
    await request(app).post('/bookings').send({ ...validBooking, phone: 'nope' });
    const list = await request(app).get('/bookings');
    expect(list.body.total).toBe(0);
  });
});

describe('GET /bookings', () => {
  it('lists critical first, then urgent, then normal, oldest first within each', async () => {
    const t = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
    await insertBooking({ patientName: 'normal-old', priority: 'normal', createdAt: t(50) });
    await insertBooking({ patientName: 'critical-new', priority: 'critical', createdAt: t(5) });
    await insertBooking({ patientName: 'urgent', priority: 'urgent', createdAt: t(30) });
    await insertBooking({ patientName: 'critical-old', priority: 'critical', createdAt: t(20) });

    const res = await request(app).get('/bookings');

    expect(res.status).toBe(200);
    expect(res.body.data.map((b: { patientName: string }) => b.patientName)).toEqual([
      'critical-old',
      'critical-new',
      'urgent',
      'normal-old',
    ]);
  });

  it('filters by a comma-separated list of statuses', async () => {
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    await insertBooking({ patientName: 'waiting', status: 'requested' });
    await insertBooking({ patientName: 'moving', status: 'en_route', ambulanceId });
    await insertBooking({ patientName: 'done', status: 'cancelled' });

    const res = await request(app).get('/bookings?status=requested,en_route');

    expect(res.body.data.map((b: { patientName: string }) => b.patientName).sort()).toEqual(['moving', 'waiting']);
    expect(res.body.total).toBe(2);
  });

  it('also accepts the status list as repeated parameters', async () => {
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    await insertBooking({ patientName: 'waiting', status: 'requested' });
    await insertBooking({ patientName: 'moving', status: 'en_route', ambulanceId });
    await insertBooking({ patientName: 'done', status: 'cancelled' });

    const res = await request(app).get('/bookings?status=requested&status=en_route');

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
  });

  it('filters by priority, combined with status', async () => {
    await insertBooking({ patientName: 'a', priority: 'critical' });
    await insertBooking({ patientName: 'b', priority: 'normal' });
    await insertBooking({ patientName: 'c', priority: 'critical', status: 'cancelled' });

    const res = await request(app).get('/bookings?priority=critical&status=requested');

    expect(res.body.data.map((b: { patientName: string }) => b.patientName)).toEqual(['a']);
  });

  it('paginates and reports the total', async () => {
    for (let i = 0; i < 5; i++) {
      await insertBooking({ patientName: `p${i}`, createdAt: new Date(Date.now() - (10 - i) * 60_000) });
    }

    const res = await request(app).get('/bookings?page=2&limit=2');

    expect(res.body).toMatchObject({ page: 2, limit: 2, total: 5 });
    expect(res.body.data.map((b: { patientName: string }) => b.patientName)).toEqual(['p2', 'p3']);
  });

  it('includes the assigned ambulance', async () => {
    const ambulanceId = await insertAmbulance({ vehicleNumber: 'TS09 EA 1101', type: 'ALS', status: 'busy' });
    await insertBooking({ status: 'assigned', ambulanceId });

    const res = await request(app).get('/bookings');

    expect(res.body.data[0].ambulance).toEqual({ id: ambulanceId, vehicleNumber: 'TS09 EA 1101', type: 'ALS' });
  });

  it.each([
    ['an unknown status', 'status=flying'],
    ['an unknown priority', 'priority=high'],
    ['page 0', 'page=0'],
    ['a limit over 100', 'limit=500'],
    ['a non-numeric page', 'page=two'],
  ])('rejects %s with 400', async (_label, query) => {
    const res = await request(app).get(`/bookings?${query}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid request');
  });
});

describe('GET /bookings/:id', () => {
  it('returns the booking with its history', async () => {
    const created = await request(app).post('/bookings').send(validBooking);
    const res = await request(app).get(`/bookings/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: created.body.id, status: 'requested' });
    expect(res.body.history[0].changedAt).toEqual(expect.any(String));
  });

  it('returns 404 for an id that does not exist', async () => {
    const res = await request(app).get('/bookings/7c9e6679-7425-40de-944b-e07fc1f90ae7');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/);
  });

  it('returns 400 for an id that is not a UUID', async () => {
    const res = await request(app).get('/bookings/123');
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('id');
  });
});

describe('unknown routes', () => {
  it('return a JSON 404', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'No route for GET /nope' });
  });
});
