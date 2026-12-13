import { createApp } from './app.js';
import { config } from './config.js';
import { createSmsHandler } from './notifications/handler.js';
import { createQueue } from './queue/index.js';

async function main(): Promise<void> {
  const queue = await createQueue(config);

  // With SQS the consumer is its own process (`npm run consumer`). The in-memory queue can't leave
  // this process, so the API runs the SMS handler itself (used for the single-service deploy).
  if (queue.driver === 'memory') {
    queue.consumer.start(createSmsHandler((line) => console.log(line)));
  }

  createApp({ publisher: queue.publisher }).listen(config.PORT, () => {
    console.log(`RapidDispatch API listening on http://localhost:${config.PORT} (queue: ${queue.driver})`);
  });
}

main().catch((err: unknown) => {
  console.error('API failed to start:', err);
  process.exit(1);
});
