import type { z } from 'zod';
import { HttpError } from './errors.js';

export type FieldError = { field: string; message: string };

/**
 * Parses `data` with `schema`, or throws a 400 listing every invalid field, e.g.
 * `{ "error": "Invalid request", "details": [{ "field": "pickup.lat", "message": "..." }] }`.
 */
export function validate<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const details: FieldError[] = result.error.issues.map((issue) => ({
    field: issue.path.join('.') || '(body)',
    message: issue.message,
  }));
  throw new HttpError(400, 'Invalid request', details);
}
