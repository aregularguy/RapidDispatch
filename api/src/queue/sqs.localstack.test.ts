/**
 * Round trip through a real SQS API (LocalStack). Needs `docker compose up -d localstack`.
 * Run with `npm run test:sqs`; `npm test` leaves it out.
 */
import { randomUUID } from 'node:crypto';
import { CreateQueueCommand, DeleteQueueCommand, GetQueueAttributesCommand, SQSClient } from '@aws-sdk/client-sqs';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { TEST_SQS_ENDPOINT } from '../test/env.js';
import { sampleEvent } from '../test/fixtures.js';
import { SqsConsumer, SqsPublisher, ensureQueue } from './sqs.js';
import type { BookingEvent } from './types.js';

const client = new SQSClient({
  region: 'ap-south-1',
  endpoint: TEST_SQS_ENDPOINT,
  credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
});

const createdQueues: string[] = [];

async function freshQueue(): Promise<string> {
  const url = await ensureQueue(client, `test-${randomUUID().slice(0, 8)}`);
  createdQueues.push(url);
  return url;
}

async function messagesOnQueue(queueUrl: string): Promise<number> {
  const attrs = await client.send(
    new GetQueueAttributesCommand({
      QueueUrl: queueUrl,
      AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible'],
    }),
  );
  return (
    Number(attrs.Attributes?.ApproximateNumberOfMessages ?? 0) +
    Number(attrs.Attributes?.ApproximateNumberOfMessagesNotVisible ?? 0)
  );
}

afterAll(async () => {
  for (const url of createdQueues) await client.send(new DeleteQueueCommand({ QueueUrl: url }));
  client.destroy();
});

describe('SQS publisher and consumer', () => {
  it('creates the queue idempotently and returns the same URL twice', async () => {
    const name = `test-${randomUUID().slice(0, 8)}`;
    const first = await ensureQueue(client, name);
    const second = await ensureQueue(client, name);
    createdQueues.push(first);
    expect(second).toBe(first);
  });

  it('reuses a queue that already exists with different settings instead of failing', async () => {
    const name = `test-${randomUUID().slice(0, 8)}`;
    const existing = await client.send(new CreateQueueCommand({ QueueName: name })); // no redrive policy
    createdQueues.push(existing.QueueUrl!);

    await expect(ensureQueue(client, name)).resolves.toBe(existing.QueueUrl);
  });

  it('delivers a published event to the consumer and deletes it afterwards', async () => {
    const queueUrl = await freshQueue();
    const received: BookingEvent[] = [];
    const consumer = new SqsConsumer(client, queueUrl, { waitTimeSeconds: 1 });
    consumer.start(async (event) => {
      received.push(event);
    });

    const event = sampleEvent({ id: randomUUID() });
    await new SqsPublisher(client, queueUrl).publish(event);

    await vi.waitFor(() => expect(received).toEqual([event]), { timeout: 10_000, interval: 200 });
    await consumer.stop();
    await vi.waitFor(async () => expect(await messagesOnQueue(queueUrl)).toBe(0), { timeout: 10_000, interval: 300 });
  });

  it('leaves a message on the queue when the handler fails, so it can be retried', async () => {
    const queueUrl = await freshQueue();
    let attempts = 0;
    const consumer = new SqsConsumer(client, queueUrl, { waitTimeSeconds: 1, visibilityTimeout: 30 });
    consumer.start(async () => {
      attempts += 1;
      throw new Error('SMS gateway down');
    });

    await new SqsPublisher(client, queueUrl).publish(sampleEvent({ id: randomUUID() }));

    await vi.waitFor(() => expect(attempts).toBeGreaterThanOrEqual(1), { timeout: 10_000, interval: 200 });
    await consumer.stop();
    expect(await messagesOnQueue(queueUrl)).toBe(1);
  });
});
