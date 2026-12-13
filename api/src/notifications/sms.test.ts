import { describe, expect, it } from 'vitest';
import { sampleEvent } from '../test/fixtures.js';
import { formatSms, maskPhone } from './sms.js';

describe('formatSms', () => {
  it('tells the patient which ambulance is coming and when', () => {
    expect(formatSms(sampleEvent())).toBe(
      'RapidDispatch: Ambulance TS09 EA 1101 (ALS) is on its way to you. ETA 12 min. Ref AB12CD34.',
    );
  });

  it('leaves the ETA out when there is none', () => {
    const event = sampleEvent();
    event.booking.etaMinutes = null;
    expect(formatSms(event)).toBe('RapidDispatch: Ambulance TS09 EA 1101 (ALS) is on its way to you. Ref AB12CD34.');
  });

  it('confirms the trip to hospital is complete', () => {
    expect(formatSms(sampleEvent({ type: 'booking.completed' }))).toBe(
      'RapidDispatch: Your trip to Hitec City General Hospital is complete. Ref AB12CD34. Get well soon.',
    );
  });
});

describe('maskPhone', () => {
  it('keeps only the last 4 digits', () => {
    expect(maskPhone('9876543210')).toBe('******3210');
  });

  it('masks short numbers completely', () => {
    expect(maskPhone('123')).toBe('***');
  });
});
