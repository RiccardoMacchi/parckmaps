import type { ImportedPark } from './osmNormalizer';

// =====================================================================
// Generazione di un file SQL di seed per la tabella parks a partire dai
// parchi normalizzati (OpenStreetMap o CSV). Il file è pensato per
// essere incollato nel SQL Editor di Supabase (nessuna service role
// key): idempotente grazie a ON CONFLICT sulla chiave esterna univoca.
// Con `replaceImported` il seed RISCRIVE la base dati: i parchi
// importati (non creati dagli utenti) assenti dal seed vengono rimossi.
// Modulo puro (niente I/O): usato dallo script di import e dai test.
// =====================================================================

export interface SeedSqlOptions {
  // Elimina i parchi importati (source ≠ 'user') non presenti nel seed.
  // I parchi creati dagli utenti non vengono MAI toccati.
  replaceImported?: boolean;
}

export interface SeedSqlSplitOptions extends SeedSqlOptions {
  // Parchi per file: ~1 KB a riga, il default resta sotto il limite di
  // dimensione delle query del SQL Editor di Supabase.
  parksPerPart?: number;
}

const CHUNK = 500;
export const DEFAULT_PARKS_PER_PART = 1000;

const sqlString = (value: string): string => `'${value.replace(/'/g, "''")}'`;
const sqlOpt = (value?: string): string =>
  value === undefined || value === '' ? 'null' : sqlString(value);
const sqlBool = (value?: boolean): string =>
  value === undefined ? 'null' : value ? 'true' : 'false';
const sqlNum = (value: number): string => {
  if (!Number.isFinite(value)) throw new Error(`Valore numerico non valido: ${value}`);
  return String(value);
};
const sqlJson = (value: Record<string, string>): string =>
  `${sqlString(JSON.stringify(value))}::jsonb`;

const chunked = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

const PARK_COLUMNS =
  '(name, latitude, longitude, address, city, country_code, description, source, ' +
  'external_source_type, external_source_id, external_tags, verification_status, ' +
  'visibility, access_type, surface_type, lighting, opening_hours, last_synced_at)';

const parkValues = (p: ImportedPark): string => {
  const r = p.row;
  return (
    '(' +
    [
      sqlString(r.name),
      sqlNum(r.latitude),
      sqlNum(r.longitude),
      sqlOpt(r.address),
      sqlOpt(r.city),
      sqlOpt(r.country_code),
      sqlOpt(r.description),
      sqlString(r.source),
      sqlString(r.external_source_type),
      sqlString(r.external_source_id),
      sqlJson(r.external_tags),
      sqlString(r.verification_status),
      sqlString(r.visibility),
      sqlString(r.access_type),
      sqlString(r.surface_type),
      sqlBool(r.lighting),
      sqlOpt(r.opening_hours),
      sqlString(r.last_synced_at),
    ].join(', ') +
    ')'
  );
};

// Upsert dei parchi, a blocchi per non generare statement enormi.
function pushParkUpserts(lines: string[], parks: ImportedPark[]): void {
  for (const chunk of chunked(parks, CHUNK)) {
    lines.push(`insert into public.parks ${PARK_COLUMNS} values`);
    lines.push(chunk.map(parkValues).join(',\n'));
    lines.push('on conflict (source, external_source_type, external_source_id) do update set');
    lines.push(
      '  name = excluded.name, latitude = excluded.latitude, longitude = excluded.longitude,'
    );
    lines.push(
      '  address = excluded.address, city = excluded.city, description = excluded.description,'
    );
    lines.push(
      '  external_tags = excluded.external_tags, access_type = excluded.access_type,'
    );
    lines.push(
      '  surface_type = excluded.surface_type, lighting = excluded.lighting,'
    );
    lines.push(
      '  opening_hours = excluded.opening_hours, last_synced_at = excluded.last_synced_at;'
    );
    lines.push('');
  }
}

// Riallineamento attrezzi: si azzerano solo quelli dei parchi presenti
// nel seed CON attrezzi dichiarati, poi si reinseriscono. Gli attrezzi
// dei parchi utente — e quelli aggiunti da proposte/moderatori sui
// parchi senza attrezzi nel seed — non vengono toccati.
function pushEquipmentSync(lines: string[], parks: ImportedPark[]): void {
  const withEquipment = parks.filter((p) => p.equipment.length > 0);
  const keys = withEquipment.map(
    (p) =>
      `(${sqlString(p.row.source)}, ${sqlString(p.row.external_source_type)}, ${sqlString(p.row.external_source_id)})`
  );
  for (const chunk of chunked(keys, CHUNK)) {
    lines.push('delete from public.park_equipment pe using public.parks p');
    lines.push("where pe.park_id = p.id and p.source <> 'user'");
    lines.push(
      `  and (p.source, p.external_source_type, p.external_source_id) in (values\n${chunk.join(',\n')});`
    );
    lines.push('');
  }

  const equipmentValues = withEquipment.flatMap((p) =>
    p.equipment.map(
      (eq) =>
        `(${sqlString(p.row.source)}, ${sqlString(p.row.external_source_type)}, ${sqlString(p.row.external_source_id)}, ${sqlString(eq)})`
    )
  );
  for (const chunk of chunked(equipmentValues, CHUNK * 2)) {
    lines.push('insert into public.park_equipment (park_id, equipment_type)');
    lines.push('select p.id, v.equipment_type');
    lines.push(
      `from (values\n${chunk.join(',\n')}\n) as v(source, external_source_type, external_source_id, equipment_type)`
    );
    lines.push('join public.parks p on p.source = v.source');
    lines.push('  and p.external_source_type = v.external_source_type');
    lines.push('  and p.external_source_id = v.external_source_id');
    lines.push('on conflict (park_id, equipment_type) do nothing;');
    lines.push('');
  }
}

export function buildSeedSql(
  parks: ImportedPark[],
  generatedAt: string = new Date().toISOString(),
  options: SeedSqlOptions = {}
): string {
  if (parks.length === 0) return '-- Nessun parco da inserire.\n';

  const sources = [...new Set(parks.map((p) => p.row.source))];
  const lines: string[] = [];
  lines.push('-- =====================================================================');
  lines.push(`-- ParkMaps · seed parchi (fonti: ${sources.join(', ')})`);
  lines.push(`-- Generato il ${generatedAt} con scripts/importParks.ts --seed-sql`);
  lines.push(`-- Parchi: ${parks.length}`);
  if (sources.includes('openstreetmap')) {
    lines.push('-- Dati © OpenStreetMap contributors (ODbL)');
  }
  lines.push('-- Prerequisito: migrazione 20260713000000_parks.sql già eseguita.');
  lines.push('-- Idempotente: rieseguirlo aggiorna i record esistenti senza duplicati.');
  if (options.replaceImported) {
    lines.push('-- MODALITÀ RISCRITTURA: i parchi importati assenti dal seed vengono');
    lines.push('-- eliminati (con foto/preferiti/segnalazioni collegati, via cascade).');
    lines.push('-- I parchi creati dagli utenti non vengono toccati.');
  }
  lines.push('-- =====================================================================');
  lines.push('');
  lines.push('begin;');
  lines.push('');

  // Chiavi del seed in una temp table: servono all'upsert "riscrittura"
  // per individuare i record importati non più presenti.
  if (options.replaceImported) {
    lines.push('create temp table _seed_keys (');
    lines.push('  source text, external_source_type text, external_source_id text');
    lines.push(') on commit drop;');
    const keyValues = parks.map(
      (p) =>
        `(${sqlString(p.row.source)}, ${sqlString(p.row.external_source_type)}, ${sqlString(p.row.external_source_id)})`
    );
    for (const chunk of chunked(keyValues, CHUNK)) {
      lines.push(`insert into _seed_keys values\n${chunk.join(',\n')};`);
    }
    lines.push('');
    lines.push("delete from public.parks p");
    lines.push("where p.source <> 'user'");
    lines.push('  and not exists (');
    lines.push('    select 1 from _seed_keys k');
    lines.push('    where k.source = p.source');
    lines.push('      and k.external_source_type = p.external_source_type');
    lines.push('      and k.external_source_id = p.external_source_id');
    lines.push('  );');
    lines.push('');
  }

  pushParkUpserts(lines, parks);
  pushEquipmentSync(lines, parks);

  lines.push('commit;');
  lines.push('');
  return lines.join('\n');
}

// Variante in più parti per il SQL Editor di Supabase, che rifiuta le
// query troppo grandi: ogni parte è una transazione autonoma, da
// eseguire NELL'ORDINE. Con `replaceImported` la pulizia dei vecchi
// parchi avviene nell'ULTIMA parte: non potendo condividere una temp
// table tra transazioni, si sfrutta last_synced_at — tutte le parti
// scrivono lo stesso timestamp `generatedAt`, quindi ciò che alla fine
// risulta più vecchio è un import precedente e va rimosso.
export function buildSeedSqlParts(
  parks: ImportedPark[],
  generatedAt: string = new Date().toISOString(),
  options: SeedSqlSplitOptions = {}
): string[] {
  if (parks.length === 0) return ['-- Nessun parco da inserire.\n'];
  if (options.replaceImported) {
    // La delete finale confronta last_synced_at con generatedAt: se una
    // riga del seed avesse un timestamp più vecchio verrebbe eliminata
    // subito dopo l'inserimento. Meglio fallire in generazione.
    const stale = parks.find((p) => p.row.last_synced_at !== generatedAt);
    if (stale) {
      throw new Error(
        `Seed in modalità riscrittura: last_synced_at (${stale.row.last_synced_at}) ` +
          `deve coincidere con generatedAt (${generatedAt}) per tutti i parchi.`
      );
    }
  }

  const perPart = options.parksPerPart ?? DEFAULT_PARKS_PER_PART;
  const slices = chunked(parks, perPart);
  const total = slices.length;
  const sources = [...new Set(parks.map((p) => p.row.source))];

  return slices.map((slice, index) => {
    const isLast = index === total - 1;
    const lines: string[] = [];
    lines.push('-- =====================================================================');
    lines.push(
      `-- ParkMaps · seed parchi — parte ${index + 1}/${total} (fonti: ${sources.join(', ')})`
    );
    lines.push(`-- Generato il ${generatedAt} con scripts/importParks.ts --seed-sql --split`);
    lines.push(`-- Parchi in questa parte: ${slice.length} (totale seed: ${parks.length})`);
    if (sources.includes('openstreetmap')) {
      lines.push('-- Dati © OpenStreetMap contributors (ODbL)');
    }
    lines.push('-- Prerequisito: migrazione 20260713000000_parks.sql già eseguita.');
    lines.push("-- Eseguire le parti NELL'ORDINE: ognuna è una transazione autonoma.");
    lines.push('-- Idempotente: rieseguire tutto aggiorna i record senza duplicati.');
    if (options.replaceImported) {
      if (isLast) {
        lines.push('-- ULTIMA PARTE (riscrittura): dopo gli upsert elimina i parchi');
        lines.push('-- importati rimasti a un last_synced_at più vecchio di questo seed.');
        lines.push('-- Eseguirla SOLO dopo tutte le precedenti; i parchi utente restano.');
      } else {
        lines.push("-- La rimozione dei vecchi parchi importati avviene nell'ultima parte.");
      }
    }
    lines.push('-- =====================================================================');
    lines.push('');
    lines.push('begin;');
    lines.push('');

    pushParkUpserts(lines, slice);
    pushEquipmentSync(lines, slice);

    if (options.replaceImported && isLast) {
      lines.push('-- Tutte le parti hanno scritto last_synced_at = generatedAt: i parchi');
      lines.push('-- importati rimasti indietro appartengono a un import precedente.');
      lines.push('delete from public.parks');
      lines.push("where source <> 'user'");
      lines.push(`  and (last_synced_at is null or last_synced_at < ${sqlString(generatedAt)});`);
      lines.push('');
    }

    lines.push('commit;');
    lines.push('');
    return lines.join('\n');
  });
}
