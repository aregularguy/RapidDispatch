import { runner } from 'node-pg-migrate';
import { TEST_DATABASE_URL } from './env.js';

/** Runs once before the integration tests: brings the test database schema up to date. */
export default async function setup(): Promise<void> {
  const databaseUrl = TEST_DATABASE_URL;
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
