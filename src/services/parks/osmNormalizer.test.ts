import { describe, expect, it } from 'vitest';
import {
  buildOverpassQuery,
  equipmentFromTags,
  normalizeOverpassElement,
  surfaceFromTags,
  accessFromTags,
  type OverpassElement,
} from './osmNormalizer';

const node: OverpassElement = {
  type: 'node',
  id: 123456,
  lat: 45.4642,
  lon: 9.19,
  tags: {
    leisure: 'fitness_station',
    name: 'Parco Sempione Workout',
    fitness_station: 'horizontal_bar;parallel_bars',
    'fitness_station:rings': 'yes',
    surface: 'rubber',
    lit: 'yes',
    access: 'yes',
    opening_hours: 'Mo-Su 06:00-23:00',
    'addr:city': 'Milano',
    'addr:street': 'Viale Gadio',
    ele: '120', // tag non utile: non va conservato
  },
};

describe('normalizeOverpassElement', () => {
  it('normalizza un nodo completo', () => {
    const result = normalizeOverpassElement(node, '2026-07-13T00:00:00Z');
    expect(result).not.toBeNull();
    const { row, equipment } = result!;
    expect(row.name).toBe('Parco Sempione Workout');
    expect(row.latitude).toBe(45.4642);
    expect(row.longitude).toBe(9.19);
    expect(row.source).toBe('openstreetmap');
    expect(row.external_source_type).toBe('node');
    expect(row.external_source_id).toBe('123456');
    expect(row.visibility).toBe('public');
    expect(row.verification_status).toBe('verified');
    expect(row.surface_type).toBe('rubber');
    expect(row.lighting).toBe(true);
    expect(row.access_type).toBe('free');
    expect(row.opening_hours).toBe('Mo-Su 06:00-23:00');
    expect(row.city).toBe('Milano');
    expect(row.address).toBe('Viale Gadio');
    expect(row.last_synced_at).toBe('2026-07-13T00:00:00Z');
    expect(equipment).toEqual(['pull_up_bar', 'parallel_bars', 'rings']);
    // Conserva solo i tag utili.
    expect(row.external_tags.ele).toBeUndefined();
    expect(row.external_tags.surface).toBe('rubber');
  });

  it('usa il centroide per way/relation (out center)', () => {
    const way: OverpassElement = {
      type: 'way',
      id: 42,
      center: { lat: 41.9, lon: 12.49 },
      tags: { leisure: 'pitch', sport: 'calisthenics' },
    };
    const result = normalizeOverpassElement(way);
    expect(result!.row.latitude).toBe(41.9);
    expect(result!.row.external_source_type).toBe('way');
    expect(result!.row.name).toBe('Calisthenics park'); // fallback senza nome
  });

  it('scarta elementi senza coordinate', () => {
    expect(normalizeOverpassElement({ type: 'way', id: 1, tags: {} })).toBeNull();
  });

  it('ripiega sul fallback anche con nomi sotto i 2 caratteri (vincolo DB)', () => {
    const node: OverpassElement = {
      type: 'node',
      id: 7,
      lat: 45.5,
      lon: 9.2,
      tags: { leisure: 'fitness_station', name: '.', 'name:it': 'Parco Lambro' },
    };
    // Il primo nome valido (>= 2 caratteri) vince sul tag "name" spazzatura.
    expect(normalizeOverpassElement(node)!.row.name).toBe('Parco Lambro');

    const onlyBad: OverpassElement = {
      type: 'node',
      id: 8,
      lat: 45.5,
      lon: 9.2,
      tags: { leisure: 'fitness_station', name: ' ' },
    };
    expect(normalizeOverpassElement(onlyBad)!.row.name).toBe('Calisthenics park');
  });
});

describe('equipmentFromTags', () => {
  it('deduplica valori equivalenti', () => {
    expect(
      equipmentFromTags({
        fitness_station: 'horizontal_bar',
        'fitness_station:horizontal_bar': 'yes',
      })
    ).toEqual(['pull_up_bar']);
  });

  it('ignora attrezzi sconosciuti', () => {
    expect(equipmentFromTags({ fitness_station: 'treadmill_alien' })).toEqual([]);
  });
});

describe('surfaceFromTags / accessFromTags', () => {
  it('mappa le superfici comuni', () => {
    expect(surfaceFromTags({ surface: 'fine_gravel' })).toBe('gravel');
    expect(surfaceFromTags({ surface: 'paving_stones' })).toBe('concrete');
    expect(surfaceFromTags({})).toBe('unknown');
  });

  it('mappa gli accessi', () => {
    expect(accessFromTags({ fee: 'yes' })).toBe('paid');
    expect(accessFromTags({ access: 'private' })).toBe('restricted');
    expect(accessFromTags({ access: 'yes' })).toBe('free');
    expect(accessFromTags({})).toBe('unknown');
  });
});

describe('buildOverpassQuery', () => {
  it('include le tre selezioni richieste e il bbox', () => {
    const q = buildOverpassQuery(45, 9, 46, 10);
    expect(q).toContain('"leisure"="fitness_station"');
    // Regex: cattura anche i tag multivalore tipo "fitness;calisthenics".
    expect(q).toContain('"sport"~"calisthenics"');
    expect(q).toContain('"leisure"="pitch"');
    expect(q).toContain('"sport"~"fitness"');
    expect(q).toContain('(45,9,46,10)');
    expect(q).toContain('out center');
  });
});
