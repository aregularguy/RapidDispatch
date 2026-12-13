import { runner } from 'node-pg-migrate';

/** Runs once before the integration tests: brings the test database schema up to date. */
export default async function setup(): Promise<void> {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? 'postgres://rapid:rapid@localhost:5433/rapid_dispatch_test';
  if (!databaseUrl.includes('_test')) {
    throw new Error(`Refusing to run integration tests against a non-test database: ${databaseUrl}`);
  }
  await runner({
    databaseUrl,
    dir: 'migrations',
    direction: 'up',
    migrationsTable: 'pgmigrations',
    log: () => {},
  });
}
