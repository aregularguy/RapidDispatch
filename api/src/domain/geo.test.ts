import { describe, expect, it } from 'vitest';
import { estimateEtaMinutes, haversineKm } from './geo.js';

const charminar = { lat: 17.3616, lng: 78.4747 };
const hitecCity = { lat: 17.4435, lng: 78.3772 };

describe('haversineKm', () => {
  it('is zero for the same point', () => {
    expect(haversineKm(charminar, charminar)).toBe(0);
  });

  it('measures one degree of latitude as about 111.2 km', () => {
    // On a sphere of radius 6371 km, 1 degree of arc = 2 * PI * 6371 / 360 = 111.19 km.
    expect(haversineKm({ lat: 17, lng: 78 }, { lat: 18, lng: 78 })).toBeCloseTo(111.19, 1);
  });

  it('shrinks a degree of longitude by cos(latitude)', () => {
    // At 17.4 deg N a degree of longitude is 111.19 * cos(17.4 deg) = 106.1 km.
    expect(haversineKm({ lat: 17.4, lng: 78 }, { lat: 17.4, lng: 79 })).toBeCloseTo(106.1, 0);
  });

  it('gives the same distance in both directions', () => {
    expect(haversineKm(charminar, hitecCity)).toBeCloseTo(haversineKm(hitecCity, charminar), 10);
  });

  it('puts Charminar to Hitec City at roughly 13.5 km in a straight line', () => {
    const km = haversineKm(charminar, hitecCity);
    expect(km).toBeGreaterThan(13);
    expect(km).toBeLessThan(14);
  });
});

describe('estimateEtaMinutes', () => {
  // Straight-line km x 1.4 road factor at 25 km/h city speed, rounded up.
  it('converts 10 km into 34 minutes', () => {
    expect(estimateEtaMinutes(10)).toBe(34); // 10 * 1.4 / 25 * 60 = 33.6
  });

  it('rounds up rather than promising an earlier arrival', () => {
    expect(estimateEtaMinutes(1)).toBe(4); // 3.36 -> 4
  });

  it('is at least one minute even when the ambulance is on the spot', () => {
    expect(estimateEtaMinutes(0)).toBe(1);
  });

  it('rejects negative or non-finite distances', () => {
    expect(() => estimateEtaMinutes(-1)).toThrow();
    expect(() => estimateEtaMinutes(Number.NaN)).toThrow();
  });
});
