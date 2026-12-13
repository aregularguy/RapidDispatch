import pg from 'pg';
import { config } from '../config.js';

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: 20,
});

// An idle connection can die (database restart, network blip). pg reports that as an 'error' event;
// without a listener Node would crash the whole process. The pool drops the dead client and opens a
// new one when needed, so logging is enough.
pool.on('error', (err) => {
  console.error('Idle Postgres connection failed (the pool will replace it):', err.message);
});
