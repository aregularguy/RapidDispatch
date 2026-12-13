/**
 * The notification consumer: a separate process that reads booking events from the queue and
 * "sends" the SMS by logging it. Run with `npm run consumer` (needs QUEUE_DRIVER=sqs).
 */
import { config } from './config.js';
import { createSmsHandler } from './notifications/handler.js';
import { createQueue } from './queue/index.js';

async function main(): Promise<void> {
  if (config.QUEUE_DRIVER !== 'sqs') {
    throw new Error('The standalone consumer needs QUEUE_DRIVER=sqs. With the memory queue, the API runs it itself.');
  }

  const { consumer } = await createQueue(config);
  consumer.start(createSmsHandler((line) => console.log(line)));
  console.log(`Notification consumer listening on queue "${config.SQS_QUEUE_NAME}"`);

  const shutdown = async (signal: string) => {
    console.log(`${signal} received, finishing the current poll...`);
    await consumer.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err: unknown) => {
  console.error('Consumer failed to start:', err);
  process.exit(1);
});
