import express from 'express';
import { pool } from './db/pool.js';
import { createBookingEvents } from './events/booking-events.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import type { BookingEvent, EventPublisher } from './queue/types.js';
import { ambulancesRouter } from './routes/ambulances.js';
import { createBookingsRouter } from './routes/bookings.js';
import { summaryRouter } from './routes/summary.js';

export type AppDeps = {
  /** Where booking events go: SQS in Docker, the in-memory queue in tests and the single-process deploy. */
  publisher: EventPublisher;
  onPublishError?: (err: unknown, event: BookingEvent) => void;
};

export function createApp(deps: AppDeps) {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  // Used by the Docker and CI health checks, so it must fail when the database is unreachable.
  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'unreachable' });
    }
  });

  app.use('/bookings', createBookingsRouter(
      createBookingEvents(deps.publisher, deps.onPublishError ? { onError: deps.onPublishError } : {}),
    ),);
  app.use('/ambulances', ambulancesRouter);
  app.use('/summary', summaryRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
