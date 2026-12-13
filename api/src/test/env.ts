// The only place test code reads process.env (application code uses src/config.ts).
// vitest.config.ts, the integration global setup and the LocalStack tests all import from here.

/** Integration tests empty the tables, so this must never point at the dev database. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://rapid:rapid@localhost:5433/rapid_dispatch_test';

export const TEST_SQS_ENDPOINT = process.env.SQS_ENDPOINT ?? 'http://localhost:4566';
