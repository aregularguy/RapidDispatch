import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import { closeDb, insertAmbulance, insertBooking, resetDb } from '../test/db.js';

const app = createApp({ publisher: new InMemoryQueue() });

beforeEach(resetDb);
afterAll(closeDb);

describe('GET /ambulances', () => {
  it('lists every ambulance with its location and status, ordered by vehicle number', async () => {
    await insertAmbulance({ vehicleNumber: 'TS09 B', type: 'BLS', lat: 17.44, lng: 78.35 });
    await insertAmbulance({ vehicleNumber: 'TS09 A', type: 'ALS', status: 'busy' });

    const res = await request(app).get('/ambulances');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({ vehicleNumber: 'TS09 A', type: 'ALS', status: 'busy' });
    expect(res.body.data[1]).toMatchObject({
      vehicleNumber: 'TS09 B',
      type: 'BLS',
      status: 'available',
      location: { lat: 17.44, lng: 78.35 },
      activeBookingId: null,
    });
  });

  it('shows which active booking a busy ambulance is on', async () => {
    const ambulanceId = await insertAmbulance({ status: 'busy' });
    await insertBooking({ status: 'completed', ambulanceId });
    const activeId = await insertBooking({ status: 'en_route', ambulanceId });

    const res = await request(app).get('/ambulances');

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].activeBookingId).toBe(activeId);
  });

  it('filters by status and type', async () => {
    await insertAmbulance({ vehicleNumber: 'ALS free', type: 'ALS' });
    await insertAmbulance({ vehicleNumber: 'ALS busy', type: 'ALS', status: 'busy' });
    await insertAmbulance({ vehicleNumber: 'BLS free', type: 'BLS' });

    const res = await request(app).get('/ambulances?status=available&type=ALS');

    expect(res.body.data.map((a: { vehicleNumber: string }) => a.vehicleNumber)).toEqual(['ALS free']);
  });

  it('returns an empty list when there are no ambulances', async () => {
    const res = await request(app).get('/ambulances');
    expect(res.body).toEqual({ data: [] });
  });

  it('rejects an unknown type with 400', async () => {
    const res = await request(app).get('/ambulances?type=helicopter');
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('type');
  });
});
