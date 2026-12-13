import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../http/validate.js';
import { getDailySummary, todayInIndia } from '../services/summary.js';

/** A real calendar date in YYYY-MM-DD form (2026-02-30 is rejected). */
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must look like 2026-12-14')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Date is not a real calendar date');

const dailyQuery = z.object({ date: calendarDate.optional() });

export const summaryRouter = Router();

/** GET /summary/daily?date=YYYY-MM-DD: bookings per status and average minutes to pickup for one day (IST). */
summaryRouter.get('/daily', async (req, res) => {
  const { date } = validate(dailyQuery, req.query);
  res.json(await getDailySummary(date ?? todayInIndia()));
});
