import type { PoolClient } from 'pg';
import { pool } from './pool.js';

/**
 * Runs `work` inside BEGIN/COMMIT on one connection. Any thrown error rolls
 * the transaction back and is re-thrown, so callers never see partial writes.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
