import express from 'express';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { ambulancesRouter } from './routes/ambulances.js';
import { bookingsRouter } from './routes/bookings.js';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/bookings', bookingsRouter);
  app.use('/ambulances', ambulancesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
