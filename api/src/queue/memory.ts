import type { BookingEvent, EventConsumer, EventHandler, EventPublisher } from './types.js';

/**
 * In-process queue with the same interface as SQS. Used by tests and by the single-process deploy.
 * Delivery happens on a later tick, so publish() returns before the handler runs, like a real queue.
 * It is not durable: events are lost if the process stops. That is the trade-off for not running SQS.
 */
export class InMemoryQueue implements EventPublisher, EventConsumer {
  /** Every published event, kept only when `record` is on (tests). Off by default so a server doesn't grow. */
  readonly published: BookingEvent[] = [];
  private handler: EventHandler | null = null;

  constructor(private readonly options: { record?: boolean; onError?: (err: unknown) => void } = {}) {}

  async publish(event: BookingEvent): Promise<void> {
    if (this.options.record) this.published.push(event);
    const handler = this.handler;
    if (!handler) return;

    setImmediate(() => {
      handler(event).catch((err: unknown) => {
        (this.options.onError ?? ((e) => console.error('Event handler failed:', e)))(err);
      });
    });
  }

  start(handler: EventHandler): void {
    this.handler = handler;
  }

  async stop(): Promise<void> {
    this.handler = null;
  }
}
