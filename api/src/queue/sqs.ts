import {
  CreateQueueCommand,
  DeleteMessageCommand,
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
} from '@aws-sdk/client-sqs';
import type { SQSClient } from '@aws-sdk/client-sqs';
import { parseBookingEvent } from './parse.js';
import type { BookingEvent, EventConsumer, EventHandler, EventPublisher } from './types.js';

/** After this many failed deliveries a message moves to the dead-letter queue instead of retrying forever. */
const MAX_RECEIVES = 5;

/**
 * Creates `<name>-dlq` and `<name>` (with a redrive policy pointing at the DLQ) and returns the main
 * queue URL. CreateQueue is idempotent, so the API and the consumer can both call this at startup.
 */
export async function ensureQueue(client: SQSClient, queueName: string): Promise<string> {
  const dlq = await client.send(new CreateQueueCommand({ QueueName: `${queueName}-dlq` }));
  const dlqAttrs = await client.send(
    new GetQueueAttributesCommand({ QueueUrl: dlq.QueueUrl, AttributeNames: ['QueueArn'] }),
  );
  const dlqArn = dlqAttrs.Attributes?.QueueArn;
  if (!dlqArn) throw new Error(`Could not read the ARN of ${queueName}-dlq`);

  try {
    const main = await client.send(
      new CreateQueueCommand({
        QueueName: queueName,
        Attributes: {
          RedrivePolicy: JSON.stringify({ deadLetterTargetArn: dlqArn, maxReceiveCount: String(MAX_RECEIVES) }),
        },
      }),
    );
    if (main.QueueUrl) return main.QueueUrl;
  } catch (err) {
    // SQS refuses CreateQueue when the queue exists with different attributes (e.g. created by hand, or
    // before the retry limit changed). The queue is still usable, so use it rather than failing to start.
    if (!isQueueAlreadyExists(err)) throw err;
    console.warn(`Queue ${queueName} already exists with different settings; using it as it is.`);
  }
  const existing = await client.send(new GetQueueUrlCommand({ QueueName: queueName }));
  if (!existing.QueueUrl) throw new Error(`Could not find or create queue ${queueName}`);
  return existing.QueueUrl;
}

function isQueueAlreadyExists(err: unknown): boolean {
  return err instanceof Error && (err.name === 'QueueAlreadyExists' || err.name === 'QueueNameExists');
}

export class SqsPublisher implements EventPublisher {
  constructor(
    private readonly client: SQSClient,
    private readonly queueUrl: string,
  ) {}

  async publish(event: BookingEvent): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(event),
        MessageAttributes: { type: { DataType: 'String', StringValue: event.type } },
      }),
    );
  }
}

/**
 * Long-polls the queue and hands each event to the handler. A message is deleted only after the
 * handler succeeds; if it throws, the message becomes visible again after the visibility timeout and
 * is retried (and goes to the DLQ after MAX_RECEIVES attempts).
 */
export class SqsConsumer implements EventConsumer {
  private running = false;
  private loop: Promise<void> | null = null;

  constructor(
    private readonly client: SQSClient,
    private readonly queueUrl: string,
    private readonly options: {
      waitTimeSeconds?: number;
      visibilityTimeout?: number;
      onError?: (err: unknown) => void;
    } = {},
  ) {}

  start(handler: EventHandler): void {
    if (this.running) return;
    this.running = true;
    this.loop = this.poll(handler);
  }

  /** Stops after the current long poll returns. */
  async stop(): Promise<void> {
    this.running = false;
    await this.loop;
  }

  private async poll(handler: EventHandler): Promise<void> {
    const onError = this.options.onError ?? ((err) => console.error('SQS consumer error:', err));

    while (this.running) {
      try {
        const result = await this.client.send(
          new ReceiveMessageCommand({
            QueueUrl: this.queueUrl,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: this.options.waitTimeSeconds ?? 20,
            VisibilityTimeout: this.options.visibilityTimeout ?? 30,
          }),
        );

        for (const message of result.Messages ?? []) {
          try {
            const event = parseBookingEvent(message.Body); // throws on a malformed message
            await handler(event);
            await this.client.send(
              new DeleteMessageCommand({ QueueUrl: this.queueUrl, ReceiptHandle: message.ReceiptHandle }),
            );
          } catch (err) {
            onError(err); // not deleted: SQS will redeliver it
          }
        }
      } catch (err) {
        onError(err);
        await new Promise((resolve) => setTimeout(resolve, 1000)); // back off if SQS is unreachable
      }
    }
  }
}
