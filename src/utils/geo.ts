import type { BBox } from '@/types/parks';

// =====================================================================
// Utility geospaziali pure (nessuna dipendenza dal provider mappe).
// =====================================================================

const EARTH_RADIUS_M = 6_371_000;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

// Distanza haversine in metri tra due coordinate.
export function haversineM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

// "850 m" sotto il km, "12,4 km" sopra.
export function formatDistance(meters: number, locale: string = 'it'): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString(locale, {
    minimumFractionDigits: km < 10 ? 1 : 0,
    maximumFractionDigits: km < 10 ? 1 : 0,
  })} km`;
}

// Bounding box (approssimato) intorno a un punto, con raggio in metri.
export function bboxAround(lat: number, lng: number, radiusM: number): BBox {
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng = dLat / Math.max(0.01, Math.cos(toRad(lat)));
  return {
    minLat: Math.max(-90, lat - dLat),
    maxLat: Math.min(90, lat + dLat),
    minLng: Math.max(-180, lng - dLng),
    maxLng: Math.min(180, lng + dLng),
  };
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

// Chiave stabile e quantizzata per il caching react-query: evita refetch
// per micro-spostamenti della mappa (~11 m a 4 decimali).
export function bboxCacheKey(bbox: BBox): string {
  const q = (n: number) => n.toFixed(3);
  return [q(bbox.minLat), q(bbox.minLng), q(bbox.maxLat), q(bbox.maxLng)].join(',');
}

// Due bbox sono "abbastanza simili" da non richiedere un nuovo fetch?
export function bboxContains(outer: BBox, inner: BBox): boolean {
  return (
    outer.minLat <= inner.minLat &&
    outer.minLng <= inner.minLng &&
    outer.maxLat >= inner.maxLat &&
    outer.maxLng >= inner.maxLng
  );
}

// Espande un bbox di un fattore (es. 1.5 = +50%) per prefetch dei bordi.
export function expandBBox(bbox: BBox, factor: number): BBox {
  const dLat = ((bbox.maxLat - bbox.minLat) * (factor - 1)) / 2;
  const dLng = ((bbox.maxLng - bbox.minLng) * (factor - 1)) / 2;
  return {
    minLat: Math.max(-90, bbox.minLat - dLat),
    maxLat: Math.min(90, bbox.maxLat + dLat),
    minLng: Math.max(-180, bbox.minLng - dLng),
    maxLng: Math.min(180, bbox.maxLng + dLng),
  };
}

// Raggi progressivi per la ricerca "parchi vicini": si allarga finché
// non ci sono risultati (10 → 20 → 50 → 100 km).
export const NEARBY_RADII_M = [10_000, 20_000, 50_000, 100_000] as const;
