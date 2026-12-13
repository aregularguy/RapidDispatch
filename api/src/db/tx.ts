import type { PoolClient } from 'pg';
import { pool } from './pool.js';

/**
 * Runs `work` inside BEGIN/COMMIT on one connection. Any thrown error rolls the transaction back and
 * is re-thrown, so callers never see partial writes.
 *
 * If the connection itself dies, the ROLLBACK fails too. The caller still gets the original error
 * (the real cause), and the broken connection is destroyed instead of going back into the pool.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  // A connection that dies while checked out also emits 'error'; listen so it can't crash the process.
  let connectionError: Error | undefined;
  const onConnectionError = (err: Error) => {
    connectionError = err;
  };
  client.on('error', onConnectionError);

  let releaseError: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      releaseError = rollbackErr instanceof Error ? rollbackErr : new Error(String(rollbackErr));
    }
    throw err;
  } finally {
    client.removeListener('error', onConnectionError);
    // Passing an error to release() destroys the client rather than reusing a broken connection.
    client.release(releaseError ?? connectionError);
  }
}
