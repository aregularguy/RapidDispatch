import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../http/validate.js';
import { listAmbulances } from '../services/ambulances.js';

const listAmbulancesQuery = z.object({
  status: z.enum(['available', 'busy']).optional(),
  type: z.enum(['BLS', 'ALS']).optional(),
});

export const ambulancesRouter = Router();

ambulancesRouter.get('/', async (req, res) => {
  const filters = validate(listAmbulancesQuery, req.query);
  res.json({ data: await listAmbulances(filters) });
});
