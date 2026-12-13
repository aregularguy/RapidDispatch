import { SQSClient } from '@aws-sdk/client-sqs';
import type { Config } from '../config.js';
import { InMemoryQueue } from './memory.js';
import { SqsConsumer, SqsPublisher, ensureQueue } from './sqs.js';
import type { EventConsumer, EventPublisher } from './types.js';

export type Queue = { driver: Config['QUEUE_DRIVER']; publisher: EventPublisher; consumer: EventConsumer };

/**
 * Picks the queue from QUEUE_DRIVER:
 * - sqs: real SQS (LocalStack when SQS_ENDPOINT is set). The consumer runs as its own process.
 * - memory: in-process; the API runs the consumer itself because events can't leave the process.
 */
export async function createQueue(config: Config): Promise<Queue> {
  if (config.QUEUE_DRIVER === 'memory') {
    const queue = new InMemoryQueue();
    return { driver: 'memory', publisher: queue, consumer: queue };
  }

  const client = new SQSClient({
    region: config.AWS_REGION,
    ...(config.SQS_ENDPOINT ? { endpoint: config.SQS_ENDPOINT } : {}),
  });
  const queueUrl = await ensureQueue(client, config.SQS_QUEUE_NAME);
  return { driver: 'sqs', publisher: new SqsPublisher(client, queueUrl), consumer: new SqsConsumer(client, queueUrl) };
}
