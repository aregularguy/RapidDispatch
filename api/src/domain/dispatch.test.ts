import { describe, expect, it } from 'vitest';
import { rankAmbulances } from './dispatch.js';
import type { CandidateAmbulance } from './dispatch.js';

// Pickup in Madhapur. Distances below are straight-line, nearest first.
const pickup = { lat: 17.4483, lng: 78.3915 };

const bslNear: CandidateAmbulance = { id: 'bls-near', type: 'BLS', lat: 17.4501, lng: 78.393 }; // ~0.25 km
const alsMid: CandidateAmbulance = { id: 'als-mid', type: 'ALS', lat: 17.4401, lng: 78.3489 }; // ~4.6 km
const bslMid: CandidateAmbulance = { id: 'bls-mid', type: 'BLS', lat: 17.4849, lng: 78.4138 }; // ~4.7 km
const alsFar: CandidateAmbulance = { id: 'als-far', type: 'ALS', lat: 17.3457, lng: 78.5522 }; // ~20 km

const ids = (ranked: { id: string }[]) => ranked.map((a) => a.id);

describe('rankAmbulances', () => {
  it('sends the nearest ALS to a critical booking even when a BLS is closer', () => {
    const ranked = rankAmbulances({ priority: 'critical', pickup }, [bslNear, alsFar, alsMid]);
    expect(ranked[0]?.id).toBe('als-mid');
  });

  it('lists every ALS before any BLS for a critical booking, each group nearest first', () => {
    const ranked = rankAmbulances({ priority: 'critical', pickup }, [bslMid, alsFar, bslNear, alsMid]);
    expect(ids(ranked)).toEqual(['als-mid', 'als-far', 'bls-near', 'bls-mid']);
  });

  it('falls back to the nearest BLS when no ALS is free for a critical booking', () => {
    const ranked = rankAmbulances({ priority: 'critical', pickup }, [bslMid, bslNear]);
    expect(ids(ranked)).toEqual(['bls-near', 'bls-mid']);
  });

  it.each(['urgent', 'normal'] as const)('sends the nearest of any type to a %s booking', (priority) => {
    const ranked = rankAmbulances({ priority, pickup }, [alsFar, bslMid, alsMid, bslNear]);
    expect(ids(ranked)).toEqual(['bls-near', 'als-mid', 'bls-mid', 'als-far']);
  });

  it('returns the distance with each ambulance', () => {
    const [first] = rankAmbulances({ priority: 'normal', pickup }, [bslNear]);
    expect(first?.distanceKm).toBeGreaterThan(0);
    expect(first?.distanceKm).toBeLessThan(0.5);
  });

  it('breaks distance ties by id so the order is stable', () => {
    const twinB: CandidateAmbulance = { ...bslNear, id: 'b' };
    const twinA: CandidateAmbulance = { ...bslNear, id: 'a' };
    expect(ids(rankAmbulances({ priority: 'normal', pickup }, [twinB, twinA]))).toEqual(['a', 'b']);
  });

  it('returns an empty list when no ambulance is free', () => {
    expect(rankAmbulances({ priority: 'critical', pickup }, [])).toEqual([]);
  });

  it('does not reorder the array it was given', () => {
    const input = [alsFar, bslNear];
    rankAmbulances({ priority: 'normal', pickup }, input);
    expect(ids(input)).toEqual(['als-far', 'bls-near']);
  });
});
