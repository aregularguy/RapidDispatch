import { describe, expect, it, vi } from 'vitest';
import { sampleEvent } from '../test/fixtures.js';
import { InMemoryQueue } from './memory.js';

describe('InMemoryQueue', () => {
  it('records every published event', async () => {
    const queue = new InMemoryQueue();
    await queue.publish(sampleEvent({ id: '1' }));
    await queue.publish(sampleEvent({ id: '2' }));
    expect(queue.published.map((e) => e.id)).toEqual(['1', '2']);
  });

  it('delivers events to the handler after publish returns, like a real queue', async () => {
    const queue = new InMemoryQueue();
    const handler = vi.fn(async () => {});
    queue.start(handler);

    await queue.publish(sampleEvent());
    expect(handler).not.toHaveBeenCalled();

    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith(sampleEvent()));
  });

  it('keeps working when a handler throws', async () => {
    const queue = new InMemoryQueue({ onError: () => {} });
    const handler = vi.fn(async () => {
      throw new Error('SMS gateway down');
    });
    queue.start(handler);

    await queue.publish(sampleEvent({ id: '1' }));
    await queue.publish(sampleEvent({ id: '2' }));

    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(2));
  });

  it('stops delivering after stop()', async () => {
    const queue = new InMemoryQueue();
    const handler = vi.fn(async () => {});
    queue.start(handler);
    await queue.stop();

    await queue.publish(sampleEvent());
    await new Promise((r) => setTimeout(r, 20));

    expect(handler).not.toHaveBeenCalled();
    expect(queue.published).toHaveLength(1);
  });
});
