import { describe, expect, it } from 'vitest';
import { csvRecords, normalizeCsv, normalizeCsvRecord, parseCsv } from './placesCsv';

const HEADER =
  'Name,Latitude,Longitude,Access,Type,Address,City,Province,Region,PostalCode,PhotoRef,PhotosCount,Status,MapsLink,Source';

const SAMPLE_ROW =
  '100% Fitness Cross198Catania,37.508341699999995,15.0603317,private,fitness_center,' +
  '"Via Federico Confalonieri, 9c, 95123 Catania CT, Italia",Catania,CT,Sicilia,95123,' +
  'places/ChIJT2yp783iExMRzQIpSsyjApk/photos/AWCwydhIxgw,10,OPERATIONAL,' +
  'https://maps.google.com/?cid=11025554935569253069&g_mp=Cidnb29nbGUubWFwcw,Places API';

describe('parseCsv', () => {
  it('gestisce campi tra virgolette con virgole interne', () => {
    const rows = parseCsv('a,"b, c",d\n1,2,3\n');
    expect(rows).toEqual([
      ['a', 'b, c', 'd'],
      ['1', '2', '3'],
    ]);
  });

  it('gestisce apici raddoppiati e a-capo nei campi', () => {
    const rows = parseCsv('x,y\n"a ""b""","riga1\nriga2"');
    expect(rows[1]).toEqual(['a "b"', 'riga1\nriga2']);
  });
});

describe('normalizeCsvRecord', () => {
  const record = () => csvRecords(`${HEADER}\n${SAMPLE_ROW}`)[0];

  it('normalizza la riga di esempio', () => {
    const park = normalizeCsvRecord(record(), '2026-07-15T00:00:00Z');
    expect(park).not.toBeNull();
    expect(park!.row.name).toBe('100% Fitness Cross198Catania');
    expect(park!.row.latitude).toBeCloseTo(37.5083417, 6);
    expect(park!.row.longitude).toBeCloseTo(15.0603317, 6);
    expect(park!.row.access_type).toBe('restricted');
    expect(park!.row.city).toBe('Catania');
    expect(park!.row.country_code).toBe('IT');
    expect(park!.row.source).toBe('google');
    expect(park!.row.external_source_type).toBe('place');
    // Place ID estratto dal PhotoRef.
    expect(park!.row.external_source_id).toBe('ChIJT2yp783iExMRzQIpSsyjApk');
    expect(park!.row.external_tags.category).toBe('fitness_center');
    expect(park!.row.external_tags.province).toBe('CT');
    expect(park!.row.external_tags.region).toBe('Sicilia');
    expect(park!.row.external_tags.postal_code).toBe('95123');
    // Il link alla foto viene rimosso automaticamente (placeholder in app).
    expect(park!.row.external_tags.photo_ref).toBeUndefined();
    expect(park!.row.external_tags.photos_count).toBeUndefined();
    expect(park!.row.last_synced_at).toBe('2026-07-15T00:00:00Z');
    // Il CSV non descrive attrezzi.
    expect(park!.equipment).toEqual([]);
  });

  it('senza PhotoRef ripiega sul cid del MapsLink', () => {
    const rec = record();
    rec.photoref = '';
    const park = normalizeCsvRecord(rec);
    expect(park!.row.external_source_id).toBe('cid:11025554935569253069');
  });

  it('senza PhotoRef e MapsLink ripiega sulle coordinate', () => {
    const rec = record();
    rec.photoref = '';
    rec.mapslink = '';
    const park = normalizeCsvRecord(rec);
    expect(park!.row.external_source_id).toBe('coord:37.508342,15.060332');
  });

  it('scarta righe non operative o senza coordinate', () => {
    const closed = record();
    closed.status = 'CLOSED_PERMANENTLY';
    expect(normalizeCsvRecord(closed)).toBeNull();

    const badCoord = record();
    badCoord.latitude = 'abc';
    expect(normalizeCsvRecord(badCoord)).toBeNull();
  });

  it('nome mancante o spazzatura → placeholder con città e stato pending', () => {
    // Il DB richiede char_length(name) >= 2: nomi come "." diventano un
    // placeholder e il parco entra come da verificare, non viene scartato.
    const dotName = record();
    dotName.name = '.';
    const park = normalizeCsvRecord(dotName);
    expect(park!.row.name).toBe('Calisthenics Park Catania');
    expect(park!.row.verification_status).toBe('pending');

    const noCity = record();
    noCity.name = '';
    noCity.city = '';
    const fallback = normalizeCsvRecord(noCity);
    expect(fallback!.row.name).toBe('Calisthenics Park');
    expect(fallback!.row.verification_status).toBe('pending');

    // I nomi validi restano verificati.
    expect(normalizeCsvRecord(record())!.row.verification_status).toBe('verified');
  });
});

describe('normalizeCsv', () => {
  it('normalizza un file intero saltando le righe invalide', () => {
    const text = `${HEADER}\n${SAMPLE_ROW}\n,,,,,,,,,,,,,,\n`;
    const parks = normalizeCsv(text);
    expect(parks).toHaveLength(1);
  });
});
