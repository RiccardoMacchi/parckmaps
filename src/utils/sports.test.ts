import { describe, expect, it } from 'vitest';
import {
  canonicalSport,
  parseSports,
  primarySport,
  serializeSports,
  sportImageName,
  sportLabel,
  toSportSlug,
} from './sports';

describe('toSportSlug', () => {
  it('normalizza maiuscole, spazi e accenti', () => {
    expect(toSportSlug('Arti Marziali')).toBe('arti_marziali');
    expect(toSportSlug('  Nuòto ')).toBe('nuoto');
    expect(toSportSlug('Tennis-Tavolo')).toBe('tennis_tavolo');
    expect(toSportSlug('CALCIO')).toBe('calcio');
  });
});

describe('parseSports', () => {
  it('separa su , ; / | e deduplica', () => {
    expect(parseSports('arti_marziali;karate')).toEqual(['arti_marziali', 'karate']);
    expect(parseSports('swimming,tennis')).toEqual(['swimming', 'tennis']);
    expect(parseSports('calcio / futsal')).toEqual(['calcio', 'futsal']);
    expect(parseSports('calcio, calcio')).toEqual(['calcio']);
  });

  it('ritorna [] per valori vuoti', () => {
    expect(parseSports('')).toEqual([]);
    expect(parseSports(null)).toEqual([]);
    expect(parseSports('   ')).toEqual([]);
  });
});

describe('serializeSports', () => {
  it('serializza in testo con virgole (round-trip)', () => {
    expect(serializeSports(['calcio', 'tennis'])).toBe('calcio,tennis');
    expect(parseSports(serializeSports(['arti_marziali', 'karate']))).toEqual([
      'arti_marziali',
      'karate',
    ]);
  });
});

describe('canonicalSport', () => {
  it('riconduce gli slug comuni (it/en) allo sport canonico', () => {
    expect(canonicalSport('calcio')).toBe('football');
    expect(canonicalSport('nuoto')).toBe('swimming');
    expect(canonicalSport('tennis_tavolo')).toBe('tennis');
    expect(canonicalSport('football')).toBe('football');
  });

  it('ritorna undefined per gli slug non noti', () => {
    expect(canonicalSport('danza')).toBeUndefined();
    expect(canonicalSport('bocce')).toBeUndefined();
  });
});

describe('sportImageName / primarySport / sportLabel', () => {
  it('il nome immagine è identico allo slug', () => {
    expect(sportImageName('calcio')).toBe('calcio');
    expect(sportImageName('arti_marziali')).toBe('arti_marziali');
  });

  it('lo sport principale è il primo (fallback other)', () => {
    expect(primarySport(['calcio', 'tennis'])).toBe('calcio');
    expect(primarySport([])).toBe('other');
  });

  it('l’etichetta è leggibile', () => {
    expect(sportLabel('arti_marziali')).toBe('Arti marziali');
    expect(sportLabel('calcio')).toBe('Calcio');
  });
});
