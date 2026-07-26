import { describe, expect, it } from 'vitest';
import { findLikelyDuplicates, nameSimilarity } from './dedup';
import type { Park } from '@/types/parks';

const makePark = (id: string, name: string, lat: number, lng: number): Park => ({
  id,
  name,
  latitude: lat,
  longitude: lng,
  source: 'user',
  verificationStatus: 'pending',
  visibility: 'public',
  accessType: 'free',
  surfaceType: 'unknown',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  sportTypes: ['calisthenics'],
  equipmentTypes: [],
});

describe('nameSimilarity', () => {
  it('è 1 per nomi identici a meno di maiuscole/punteggiatura', () => {
    expect(nameSimilarity('Parco Sempione!', 'parco sempione')).toBe(1);
  });

  it('è 0 per nomi completamente diversi', () => {
    expect(nameSimilarity('Area Fitness Nord', 'Campo Bocce')).toBe(0);
  });

  it('è parziale per sovrapposizioni', () => {
    const s = nameSimilarity('Parco Calisthenics Sempione', 'Calisthenics Sempione');
    expect(s).toBeGreaterThan(0.5);
    expect(s).toBeLessThan(1);
  });
});

describe('findLikelyDuplicates', () => {
  // ~0.00045° lat ≈ 50 m
  const base = makePark('a', 'Street Workout Park', 45.46, 9.19);

  it('segnala high confidence entro 50 m', () => {
    const dup = findLikelyDuplicates('Altro nome', 45.4601, 9.19, [base]);
    expect(dup).toHaveLength(1);
    expect(dup[0].confidence).toBe('high');
  });

  it('segnala medium tra 50 e 100 m con nome diverso', () => {
    const dup = findLikelyDuplicates('Altro nome', 45.4607, 9.19, [base]);
    expect(dup).toHaveLength(1);
    expect(dup[0].confidence).toBe('medium');
  });

  it('promuove a high con nome molto simile', () => {
    const dup = findLikelyDuplicates('Street Workout Park', 45.4607, 9.19, [base]);
    expect(dup[0].confidence).toBe('high');
  });

  it('ignora parchi oltre 100 m', () => {
    const dup = findLikelyDuplicates('Street Workout Park', 45.462, 9.19, [base]);
    expect(dup).toHaveLength(0);
  });

  it('ordina per distanza crescente', () => {
    const near = makePark('b', 'B', 45.46005, 9.19);
    const far = makePark('c', 'C', 45.4606, 9.19);
    const dup = findLikelyDuplicates('X', 45.46, 9.19, [far, near]);
    expect(dup.map((d) => d.park.id)).toEqual(['b', 'c']);
  });
});
