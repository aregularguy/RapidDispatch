import { haversineKm } from './geo.js';
import type { LatLng } from './geo.js';

export type Priority = 'critical' | 'urgent' | 'normal';
export type AmbulanceType = 'BLS' | 'ALS';

export type CandidateAmbulance = { id: string; type: AmbulanceType; lat: number; lng: number };
export type RankedAmbulance = CandidateAmbulance & { distanceKm: number };

/**
 * Orders free ambulances from best to worst for a booking. The caller passes only available
 * ambulances and tries them in this order, because another dispatcher may claim the first one.
 *
 * - critical: every ALS (nearest first), then every BLS (nearest first), so an ALS is chosen
 *   whenever one is free, and a BLS is the fallback.
 * - urgent / normal: nearest first, any type.
 *
 * Ties on distance are broken by id so the result is deterministic.
 */
export function rankAmbulances(
  booking: { priority: Priority; pickup: LatLng },
  ambulances: readonly CandidateAmbulance[],
): RankedAmbulance[] {
  const preferAls = booking.priority === 'critical';

  return ambulances
    .map((a) => ({ ...a, distanceKm: haversineKm(booking.pickup, a) }))
    .sort((a, b) => {
      if (preferAls && a.type !== b.type) return a.type === 'ALS' ? -1 : 1;
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return a.id.localeCompare(b.id);
    });
}
