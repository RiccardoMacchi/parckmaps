import { describe, expect, it } from 'vitest';
import {
  bboxAround,
  bboxCacheKey,
  bboxContains,
  expandBBox,
  formatDistance,
  haversineM,
  isValidLatLng,
} from './geo';

describe('haversineM', () => {
  it('è zero per punti coincidenti', () => {
    expect(haversineM(45.4642, 9.19, 45.4642, 9.19)).toBe(0);
  });

  it('Milano Duomo → Colosseo ≈ 477 km', () => {
    const d = haversineM(45.4642, 9.19, 41.8902, 12.4922);
    expect(d).toBeGreaterThan(470_000);
    expect(d).toBeLessThan(485_000);
  });

  it('è simmetrica', () => {
    expect(haversineM(45, 9, 41, 12)).toBeCloseTo(haversineM(41, 12, 45, 9), 6);
  });
});

describe('formatDistance', () => {
  it('mostra i metri sotto il km', () => {
    expect(formatDistance(850)).toBe('850 m');
  });

  it('mostra i km con un decimale sotto i 10 km', () => {
    expect(formatDistance(1234, 'en')).toBe('1.2 km');
  });

  it('arrotonda i km sopra i 10 km', () => {
    expect(formatDistance(12_600, 'en')).toBe('13 km');
  });

  it('gestisce valori non validi', () => {
    expect(formatDistance(Number.NaN)).toBe('—');
    expect(formatDistance(-5)).toBe('—');
  });
});

describe('bboxAround', () => {
  it('contiene il punto centrale e ha ampiezza coerente', () => {
    const bbox = bboxAround(45.4642, 9.19, 10_000);
    expect(bbox.minLat).toBeLessThan(45.4642);
    expect(bbox.maxLat).toBeGreaterThan(45.4642);
    // Il raggio verticale deve corrispondere (~10 km).
    const vertical = haversineM(bbox.minLat, 9.19, 45.4642, 9.19);
    expect(vertical).toBeGreaterThan(9000);
    expect(vertical).toBeLessThan(11_000);
  });

  it('non supera i limiti geografici', () => {
    const bbox = bboxAround(89.9, 0, 100_000);
    expect(bbox.maxLat).toBeLessThanOrEqual(90);
  });
});

describe('bboxContains / expandBBox', () => {
  const inner = { minLat: 45, minLng: 9, maxLat: 46, maxLng: 10 };

  it('un bbox espanso contiene sempre quello originale', () => {
    expect(bboxContains(expandBBox(inner, 1.5), inner)).toBe(true);
  });

  it('non contiene bbox spostati fuori', () => {
    const shifted = { minLat: 46.5, minLng: 9, maxLat: 47.5, maxLng: 10 };
    expect(bboxContains(inner, shifted)).toBe(false);
  });
});

describe('bboxCacheKey', () => {
  it('quantizza micro-differenze (niente refetch per micro-pan)', () => {
    const a = bboxCacheKey({ minLat: 45.00001, minLng: 9.00002, maxLat: 46.00001, maxLng: 10.00003 });
    const b = bboxCacheKey({ minLat: 45.00004, minLng: 9.00001, maxLat: 46.00003, maxLng: 10.00001 });
    expect(a).toBe(b);
  });
});

describe('isValidLatLng', () => {
  it('accetta coordinate valide e rifiuta le altre', () => {
    expect(isValidLatLng(45.4, 9.1)).toBe(true);
    expect(isValidLatLng(91, 0)).toBe(false);
    expect(isValidLatLng(0, 181)).toBe(false);
    expect(isValidLatLng(Number.NaN, 0)).toBe(false);
  });
});
