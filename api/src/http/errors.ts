import type { ErrorRequestHandler, RequestHandler } from 'express';

/** An error with an HTTP status. Throw it from services or routes; errorHandler formats it. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Unknown routes return JSON, not Express's default HTML page. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `No route for ${req.method} ${req.path}`));
};

/** Errors thrown by express.json() carry a `type` and a 4xx `status`. */
type BodyParserError = Error & { type: string; status: number };

function isBodyParserError(err: unknown): err is BodyParserError {
  return err instanceof Error && 'type' in err && 'status' in err && typeof err.status === 'number';
}

/** Turns every error into `{ error, details? }`. Unexpected errors become a 500 without internals. */
export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, ...(err.details === undefined ? {} : { details: err.details }) });
    return;
  }

  if (isBodyParserError(err)) {
    const message = err.type === 'entity.parse.failed' ? 'Request body is not valid JSON' : err.message;
    res.status(err.status).json({ error: message });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
};
