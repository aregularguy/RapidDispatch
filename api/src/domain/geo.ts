export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_KM = 6371;

/** Roads are longer than a straight line; 1.4 is a common rough factor for city driving. */
const ROAD_FACTOR = 1.4;

/** Average ambulance speed in Hyderabad traffic, in km/h. */
const CITY_SPEED_KMH = 25;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line ("great-circle") distance between two points, in kilometres. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Rough arrival estimate for a straight-line distance: scaled up to road distance, driven at
 * city speed, rounded up to whole minutes (never promise earlier than we can arrive), minimum 1.
 */
export function estimateEtaMinutes(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new RangeError(`distanceKm must be a non-negative number, got ${distanceKm}`);
  }
  const minutes = ((distanceKm * ROAD_FACTOR) / CITY_SPEED_KMH) * 60;
  return Math.max(1, Math.ceil(minutes));
}
