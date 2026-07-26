import { describe, expect, it } from 'vitest';
import { buildSeedSql, buildSeedSqlParts } from './seedSql';
import type { ImportedPark } from './osmNormalizer';

const makePark = (id: number, name: string): ImportedPark => ({
  row: {
    name,
    latitude: 45.4 + id / 1000,
    longitude: 9.1 + id / 1000,
    city: 'Milano',
    source: 'openstreetmap',
    external_source_type: 'node',
    external_source_id: String(id),
    external_tags: { leisure: 'fitness_station', name },
    verification_status: 'verified',
    visibility: 'public',
    access_type: 'free',
    surface_type: 'rubber',
    lighting: true,
    last_synced_at: '2026-07-14T00:00:00Z',
  },
  equipment: ['pull_up_bar', 'parallel_bars'],
});

describe('buildSeedSql', () => {
  it('genera upsert idempotente con attribuzione OSM', () => {
    const sql = buildSeedSql([makePark(1, 'Parco Uno')], '2026-07-14T00:00:00Z');
    expect(sql).toContain('© OpenStreetMap contributors');
    expect(sql).toContain('insert into public.parks');
    expect(sql).toContain(
      'on conflict (source, external_source_type, external_source_id) do update set'
    );
    expect(sql).toContain("'openstreetmap', 'node', '1'");
    expect(sql).toContain('begin;');
    expect(sql.trimEnd().endsWith('commit;')).toBe(true);
  });

  it("esegue l'escape degli apici nei nomi e nei tag", () => {
    const sql = buildSeedSql([makePark(2, "Parco dell'Amicizia")]);
    expect(sql).toContain("'Parco dell''Amicizia'");
    // Nessun apice singolo non raddoppiato davanti ad "Amicizia"
    // (vale anche per il nome dentro il JSONB dei tag originali).
    expect(sql).not.toMatch(/[^']'Amicizia/);
  });

  it('inserisce gli attrezzi tramite join sulla chiave esterna', () => {
    const sql = buildSeedSql([makePark(3, 'Parco Tre')]);
    expect(sql).toContain('insert into public.park_equipment');
    expect(sql).toContain("('openstreetmap', 'node', '3', 'pull_up_bar')");
    expect(sql).toContain('on conflict (park_id, equipment_type) do nothing;');
    // Riallineamento: cancella prima gli attrezzi dei soli parchi del seed.
    expect(sql).toContain('delete from public.park_equipment');
    expect(sql).toContain("p.source <> 'user'");
  });

  it('non tocca gli attrezzi dei parchi del seed senza attrezzi dichiarati', () => {
    const park = makePark(4, 'Parco Quattro');
    park.equipment = [];
    const sql = buildSeedSql([park]);
    // Niente riallineamento: gli attrezzi aggiunti da proposte/moderatori
    // sopravvivono ai re-import.
    expect(sql).not.toContain('delete from public.park_equipment');
    expect(sql).not.toContain('insert into public.park_equipment');
  });

  it('in modalità riscrittura elimina i parchi importati assenti dal seed', () => {
    const sql = buildSeedSql([makePark(5, 'Parco Cinque')], '2026-07-15T00:00:00Z', {
      replaceImported: true,
    });
    expect(sql).toContain('create temp table _seed_keys');
    expect(sql).toContain("('openstreetmap', 'node', '5')");
    expect(sql).toContain('delete from public.parks p');
    expect(sql).toContain("where p.source <> 'user'");
    expect(sql).toContain('not exists');
  });

  it('senza replace non elimina nulla', () => {
    const sql = buildSeedSql([makePark(6, 'Parco Sei')]);
    expect(sql).not.toContain('delete from public.parks');
  });

  it('spezza gli insert in blocchi da 500', () => {
    const parks = Array.from({ length: 501 }, (_, i) => makePark(i, `Parco ${i}`));
    const sql = buildSeedSql(parks);
    const inserts = sql.match(/insert into public\.parks /g) ?? [];
    expect(inserts.length).toBe(2);
  });

  it('gestisce il caso vuoto', () => {
    expect(buildSeedSql([])).toContain('Nessun parco');
  });

  it('rifiuta coordinate non valide', () => {
    const bad = makePark(9, 'Rotto');
    bad.row.latitude = Number.NaN;
    expect(() => buildSeedSql([bad])).toThrow();
  });
});

describe('buildSeedSqlParts', () => {
  const SYNCED_AT = '2026-07-14T00:00:00Z';

  it('spezza il seed in transazioni autonome della dimensione richiesta', () => {
    const parks = Array.from({ length: 5 }, (_, i) => makePark(i, `Parco ${i}`));
    const parts = buildSeedSqlParts(parks, SYNCED_AT, { parksPerPart: 2 });
    expect(parts.length).toBe(3);
    for (const part of parts) {
      expect(part).toContain('begin;');
      expect(part.trimEnd().endsWith('commit;')).toBe(true);
      expect(part).toContain('insert into public.parks');
    }
    expect(parts[0]).toContain('parte 1/3');
    expect(parts[2]).toContain('parte 3/3');
  });

  it('in modalità riscrittura elimina i vecchi import solo nell\'ultima parte', () => {
    const parks = Array.from({ length: 4 }, (_, i) => makePark(i, `Parco ${i}`));
    const parts = buildSeedSqlParts(parks, SYNCED_AT, {
      parksPerPart: 2,
      replaceImported: true,
    });
    expect(parts.length).toBe(2);
    expect(parts[0]).not.toContain('delete from public.parks');
    expect(parts[1]).toContain('delete from public.parks');
    expect(parts[1]).toContain("source <> 'user'");
    expect(parts[1]).toContain(`last_synced_at < '${SYNCED_AT}'`);
    expect(parts[1]).toContain('last_synced_at is null');
  });

  it('senza replace nessuna parte elimina parchi', () => {
    const parks = [makePark(1, 'Uno'), makePark(2, 'Due')];
    const parts = buildSeedSqlParts(parks, SYNCED_AT, { parksPerPart: 1 });
    for (const part of parts) expect(part).not.toContain('delete from public.parks');
  });

  it('rifiuta la riscrittura se last_synced_at non coincide con generatedAt', () => {
    // Altrimenti la delete finale eliminerebbe righe appena inserite.
    const park = makePark(1, 'Uno');
    expect(() =>
      buildSeedSqlParts([park], '2026-07-15T00:00:00Z', { replaceImported: true })
    ).toThrow(/last_synced_at/);
  });

  it('gestisce il caso vuoto', () => {
    expect(buildSeedSqlParts([])).toEqual(['-- Nessun parco da inserire.\n']);
  });
});
