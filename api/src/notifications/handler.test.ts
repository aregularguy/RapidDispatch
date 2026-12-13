import { describe, expect, it } from 'vitest';
import { sampleEvent } from '../test/fixtures.js';
import { createSmsHandler } from './handler.js';

describe('createSmsHandler', () => {
  it('logs the SMS with the phone number masked', async () => {
    const lines: string[] = [];
    const handle = createSmsHandler((line) => lines.push(line));

    await handle(sampleEvent());

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^SMS to \*{6}3210: RapidDispatch: Ambulance TS09 EA 1101/);
    expect(lines[0]).not.toContain('9876543210');
  });

  it('sends nothing the second time it sees the same event id', async () => {
    const lines: string[] = [];
    const handle = createSmsHandler((line) => lines.push(line));

    await handle(sampleEvent({ id: 'same' }));
    await handle(sampleEvent({ id: 'same' }));
    await handle(sampleEvent({ id: 'other' }));

    expect(lines).toHaveLength(2);
  });

  it('only remembers recent ids, so memory stays bounded', async () => {
    const lines: string[] = [];
    const handle = createSmsHandler((line) => lines.push(line), { rememberLast: 2 });

    await handle(sampleEvent({ id: 'a' }));
    await handle(sampleEvent({ id: 'b' }));
    await handle(sampleEvent({ id: 'c' })); // 'a' is forgotten here
    await handle(sampleEvent({ id: 'a' }));

    expect(lines).toHaveLength(4);
  });
});
