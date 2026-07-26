import { haversineM } from '@/utils/geo';
import type { Park } from '@/types/parks';

// =====================================================================
// Controllo duplicati: euristica prudente. Non unisce mai da sola,
// segnala solamente i candidati per revisione umana.
// =====================================================================

export interface DuplicateCandidate {
  park: Park;
  distanceM: number;
  nameSimilarity: number; // 0..1
  confidence: 'high' | 'medium';
}

// Raggio entro cui due parchi sono considerati potenziali duplicati.
export const DUPLICATE_RADIUS_M = 100;

const normalizeName = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Similarità Jaccard sui token del nome (robusta a ordine e punteggiatura).
export function nameSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeName(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeName(b).split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const token of ta) if (tb.has(token)) common += 1;
  return common / (ta.size + tb.size - common);
}

// Cerca possibili duplicati di (name, lat, lng) fra i parchi indicati.
// "high": entro 50 m, oppure entro 100 m con nome molto simile.
// "medium": entro 100 m.
export function findLikelyDuplicates(
  name: string,
  lat: number,
  lng: number,
  parks: Park[]
): DuplicateCandidate[] {
  const candidates: DuplicateCandidate[] = [];
  for (const park of parks) {
    const distanceM = haversineM(lat, lng, park.latitude, park.longitude);
    if (distanceM > DUPLICATE_RADIUS_M) continue;
    const similarity = nameSimilarity(name, park.name);
    candidates.push({
      park,
      distanceM,
      nameSimilarity: similarity,
      confidence: distanceM <= 50 || similarity >= 0.6 ? 'high' : 'medium',
    });
  }
  return candidates.sort((a, b) => a.distanceM - b.distanceM);
}
