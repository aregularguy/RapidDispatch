/**
 * What happens when Postgres connections die: the API must survive and report the real error.
 * pg_terminate_backend() kills a connection from the server side, like a database restart would.
 */
import pg from 'pg';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryQueue } from '../queue/memory.js';
import { closeDb } from '../test/db.js';
import { TEST_DATABASE_URL } from '../test/env.js';
import { pool } from './pool.js';
import { withTransaction } from './tx.js';

afterAll(closeDb);

describe('database connection failures', () => {
  it('keeps running when an idle pooled connection is killed', async () => {
    const client = await pool.connect();
    const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    client.release(); // now idle in the pool

    // Kill it from a separate connection (not the pool, which would hand us that same idle client).
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    await admin.query('SELECT pg_terminate_backend($1)', [rows[0]!.pid]);
    await admin.end();
    await new Promise((resolve) => setTimeout(resolve, 200)); // let the pool notice

    // Without a pool 'error' listener the process would have crashed before reaching this line.
    const after = await pool.query<{ ok: number }>('SELECT 1 AS ok');
    expect(after.rows[0]?.ok).toBe(1);
  });

  it('reports the original error when the connection dies mid-transaction, and recovers', async () => {
    const failure = withTransaction(async (client) => {
      await client.query('SELECT pg_terminate_backend(pg_backend_pid())');
    });

    // The ROLLBACK also fails on the dead connection; the caller must still see why the work failed.
    await expect(failure).rejects.toThrow(/administrator command/);

    const after = await pool.query<{ ok: number }>('SELECT 1 AS ok');
    expect(after.rows[0]?.ok).toBe(1);
  });
});

describe('GET /health', () => {
  const app = createApp({ publisher: new InMemoryQueue() });

  it('says ok when the database answers', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('returns 503 when the database does not answer', async () => {
    const spy = vi.spyOn(pool, 'query').mockRejectedValueOnce(new Error('connect ECONNREFUSED') as never);

    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'unavailable', database: 'unreachable' });
    spy.mockRestore();
  });
});
