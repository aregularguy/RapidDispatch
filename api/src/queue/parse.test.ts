import { describe, expect, it } from 'vitest';
import { sampleEvent } from '../test/fixtures.js';
import { parseBookingEvent } from './parse.js';

describe('parseBookingEvent', () => {
  it('accepts a valid event', () => {
    const event = sampleEvent();
    expect(parseBookingEvent(JSON.stringify(event))).toEqual(event);
  });

  it('accepts an event with no ambulance or ETA', () => {
    const event = sampleEvent({ type: 'booking.completed' });
    event.booking.ambulance = null;
    event.booking.etaMinutes = null;
    expect(parseBookingEvent(JSON.stringify(event))).toEqual(event);
  });

  it.each([
    ['an empty message', undefined],
    ['text that is not JSON', 'hello'],
    ['an unknown event type', JSON.stringify(sampleEvent({ type: 'booking.cancelled' as never }))],
    ['an event without its booking', JSON.stringify({ ...sampleEvent(), booking: undefined })],
    ['a booking without a phone', JSON.stringify({ ...sampleEvent(), booking: { ...sampleEvent().booking, phone: 7 } })],
  ])('rejects %s', (_label, body) => {
    expect(() => parseBookingEvent(body)).toThrow(/Invalid booking event/);
  });
});
