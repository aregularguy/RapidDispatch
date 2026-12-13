import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { BookingStatus } from '../domain/status.js';
import { InMemoryQueue } from '../queue/memory.js';
import { closeDb, insertAmbulance, insertBooking, insertHistory, resetDb } from '../test/db.js';

const app = createApp({ publisher: new InMemoryQueue() });
const summary = (query = '') => request(app).get(`/summary/daily${query}`);

/** A time on 2026-12-10 in India (IST = UTC+5:30), e.g. ist('09:00'). */
const ist = (hhmm: string, day = '2026-12-10') => new Date(`${day}T${hhmm}:00+05:30`);

/** Inserts a booking in any status (with its own ambulance when the status needs one). */
async function bookingIn(status: BookingStatus, createdAt: Date): Promise<string> {
  const needsAmbulance = !['requested', 'cancelled'].includes(status);
  const ambulanceId = needsAmbulance ? await insertAmbulance({ status: 'busy' }) : null;
  return insertBooking({ status, ambulanceId, createdAt });
}

beforeEach(resetDb);
afterAll(closeDb);

describe('GET /summary/daily', () => {
  it('counts the bookings created that day, per status, with every status listed', async () => {
    await bookingIn('requested', ist('08:00'));
    await bookingIn('requested', ist('09:00'));
    await bookingIn('en_route', ist('10:00'));
    await bookingIn('completed', ist('11:00'));
    await bookingIn('cancelled', ist('12:00'));

    const res = await summary('?date=2026-12-10');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      date: '2026-12-10',
      timezone: 'Asia/Kolkata',
      totalBookings: 5,
      byStatus: {
        requested: 2,
        assigned: 0,
        en_route: 1,
        at_pickup: 0,
        to_hospital: 0,
        completed: 1,
        cancelled: 1,
      },
    });
  });

  it('uses the Indian calendar day, not the UTC one', async () => {
    // Each booking gets its own status so the counts show exactly which ones were included.
    await bookingIn('en_route', ist('00:10')); // the 10th in India, but 18:40 UTC on the 9th
    await bookingIn('requested', ist('12:00')); // the 10th in both
    await bookingIn('cancelled', ist('04:00', '2026-12-11')); // the 11th in India, but 22:30 UTC on the 10th
    await bookingIn('completed', ist('23:50', '2026-12-09')); // the 9th in both

    const res = await summary('?date=2026-12-10');

    expect(res.body.byStatus).toMatchObject({ en_route: 1, requested: 1, cancelled: 0, completed: 0 });
    expect(res.body.totalBookings).toBe(2);
  });

  it('averages the minutes from request to ambulance at pickup', async () => {
    const a = await bookingIn('completed', ist('09:00'));
    await insertHistory(a, 'at_pickup', ist('09:12')); // 12 minutes
    const b = await bookingIn('at_pickup', ist('10:00'));
    await insertHistory(b, 'at_pickup', ist('10:20')); // 20 minutes
    await bookingIn('en_route', ist('11:00')); // not at pickup yet: left out of the average

    const res = await summary('?date=2026-12-10');

    expect(res.body.averageMinutesToPickup).toBe(16);
    expect(res.body.tripsReachedPickup).toBe(2);
  });

  it('rounds the average to one decimal place', async () => {
    const a = await bookingIn('completed', ist('09:00'));
    await insertHistory(a, 'at_pickup', ist('09:10'));
    const b = await bookingIn('completed', ist('10:00'));
    await insertHistory(b, 'at_pickup', ist('10:11'));
    const c = await bookingIn('completed', ist('11:00'));
    await insertHistory(c, 'at_pickup', ist('11:11'));

    const res = await summary('?date=2026-12-10');

    expect(res.body.averageMinutesToPickup).toBe(10.7); // 32 / 3 = 10.666...
  });

  it('reports no average, not zero, when no trip reached pickup', async () => {
    await bookingIn('requested', ist('09:00'));

    const res = await summary('?date=2026-12-10');

    expect(res.body.averageMinutesToPickup).toBeNull();
    expect(res.body.tripsReachedPickup).toBe(0);
  });

  it('returns zeros for a day with no bookings', async () => {
    const res = await summary('?date=2026-01-01');

    expect(res.status).toBe(200);
    expect(res.body.totalBookings).toBe(0);
    expect(Object.values(res.body.byStatus)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('defaults to today in India', async () => {
    await bookingIn('requested', new Date());

    const res = await summary();
    const todayInIndia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

    expect(res.body.date).toBe(todayInIndia);
    expect(res.body.totalBookings).toBe(1);
  });

  it.each(['2026-13-01', '2026-02-30', '10-12-2026', 'today'])('rejects the date %s with 400', async (date) => {
    const res = await summary(`?date=${date}`);
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('date');
  });
});
