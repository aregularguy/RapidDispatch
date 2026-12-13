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

  const base = {
    region: config.AWS_REGION,
    ...(config.SQS_ENDPOINT ? { endpoint: config.SQS_ENDPOINT } : {}),
  };
  // Publishing happens inside an HTTP request, so it gets short timeouts. The consumer long-polls
  // for up to 20 s, so its socket timeout must be longer than that.
  const publishClient = new SQSClient({ ...base, requestHandler: { connectionTimeout: 2000, requestTimeout: 5000 } });
  const consumeClient = new SQSClient({ ...base, requestHandler: { connectionTimeout: 2000, requestTimeout: 30_000 } });

  const queueUrl = await ensureQueue(publishClient, config.SQS_QUEUE_NAME);
  return {
    driver: 'sqs',
    publisher: new SqsPublisher(publishClient, queueUrl),
    consumer: new SqsConsumer(consumeClient, queueUrl),
  };
}
