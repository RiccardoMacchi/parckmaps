/* eslint-disable no-console */
// =====================================================================
// Import/sincronizzazione parchi da OpenStreetMap via Overpass API.
//
// Modalità A — seed SQL (consigliata per la base dati iniziale):
//   genera un file .sql da incollare nel SQL Editor di Supabase.
//   NON servono chiavi: lo script non tocca il database.
//
//     npm run import:parks -- --preset italia --seed-sql supabase/seed/parks_italia.sql
//
// Modalità B — import diretto nel database (sincronizzazioni successive):
//   richiede la SERVICE ROLE key: eseguire SOLO da ambiente amministratore.
//
//     SUPABASE_URL=https://xxx.supabase.co \
//     SUPABASE_SERVICE_ROLE_KEY=... \
//     npm run import:parks -- --bbox 45.35,9.02,45.57,9.32
//
// Opzioni:
//   --bbox minLat,minLng,maxLat,maxLng   area da importare
//   --preset <nome>                      area predefinita (vedi PRESETS)
//   --from-json file.json [...]         usa risposte Overpass già salvate
//   --from-csv file.csv [...]           importa da CSV di luoghi (vedi
//                                        src/services/parks/placesCsv.ts)
//   --seed-sql file.sql                  scrive un seed SQL invece di importare
//   --replace                            (solo con --seed-sql) RISCRIVE la base
//                                        dati: elimina i parchi importati assenti
//                                        dal seed (i parchi utente restano)
//   --split [n]                          (solo con --seed-sql) spezza il seed in
//                                        più file .partNN.sql da n parchi l'uno
//                                        (default 1000, ~1 MB a file), eseguibili
//                                        in ordine nel SQL Editor di Supabase
//   --overpass-url URL                   endpoint Overpass alternativo
//   --cache-dir <dir>                    cache tile (default .overpass-cache)
//   --dry-run                            mostra cosa verrebbe importato
//
// Ripresa dopo errori: ogni tile scaricata viene salvata su disco nella
// cache; una tile che fallisce non interrompe il run (si prosegue e la
// si segnala alla fine). Rilanciando LO STESSO comando si riparte da
// dove ci si era fermati: le tile in cache non vengono riscaricate.
//
// Nota Windows/PowerShell: npm può rimuovere i flag "--xxx" dopo "--".
// Sono quindi accettate anche la forma --flag=valore e quella
// posizionale, riconosciuta dal formato:
//   npm run import:parks -- italia supabase/seed/parks_italia.sql
//
// La chiave univoca (source, external_source_type, external_source_id)
// rende import e seed idempotenti: rieseguirli aggiorna i record
// esistenti (sincronizzazione incrementale) senza creare duplicati.
// Dati © OpenStreetMap contributors, licenza ODbL.
// =====================================================================

import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  buildOverpassQuery,
  normalizeOverpassElement,
  type ImportedPark,
  type OverpassElement,
} from '../src/services/parks/osmNormalizer';
import { normalizeCsv } from '../src/services/parks/placesCsv';
import {
  buildSeedSql,
  buildSeedSqlParts,
  DEFAULT_PARKS_PER_PART,
} from '../src/services/parks/seedSql';

// Endpoint Overpass pubblici: se il primo rifiuta (o è sovraccarico) si
// passa automaticamente al successivo. --overpass-url li sostituisce.
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
// La usage policy OSM richiede uno User-Agent identificativo: senza,
// overpass-api.de risponde 406 Not Acceptable.
const USER_AGENT = 'SportLands-places-import/1.0 (+https://github.com/RiccardoMacchi/sportlands)';
// Aree troppo grandi sovraccaricano Overpass: si spezzano in tile.
const MAX_TILE_DEG = 2;
// Pausa di cortesia tra le tile e timeout per mirror che restano appesi.
const TILE_PAUSE_MS = 5000;
const REQUEST_TIMEOUT_MS = 180_000;
const DEFAULT_CACHE_DIR = '.overpass-cache';

type BBoxTuple = [number, number, number, number]; // minLat, minLng, maxLat, maxLng

// Aree predefinite (bbox approssimativi, abbondanti di proposito).
const PRESETS: Record<string, BBoxTuple> = {
  italia: [35.2, 6.6, 47.2, 18.8],
  milano: [45.35, 9.02, 45.57, 9.32],
  roma: [41.75, 12.3, 42.05, 12.7],
  torino: [44.98, 7.55, 45.15, 7.78],
  napoli: [40.78, 14.1, 40.93, 14.36],
  bologna: [44.42, 11.25, 44.56, 11.44],
  firenze: [43.72, 11.15, 43.84, 11.33],
};

interface CliOptions {
  bbox: BBoxTuple | null;
  fromJson: string[];
  fromCsv: string[];
  seedSql: string | null;
  replace: boolean;
  // Parchi per file quando il seed va spezzato in più parti (null = file unico).
  split: number | null;
  overpassUrls: string[];
  cacheDir: string;
  dryRun: boolean;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const BBOX_RE = /^-?\d+(\.\d+)?(,\s*-?\d+(\.\d+)?){3}$/;

function parseBBox(raw: string | undefined): BBoxTuple {
  const parts = (raw ?? '').split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    fail('Formato bbox non valido. Esempio: --bbox 45.35,9.02,45.57,9.32');
  }
  const [minLat, minLng, maxLat, maxLng] = parts;
  if (minLat >= maxLat || minLng >= maxLng) {
    fail('Bbox degenere: richiesto minLat<maxLat e minLng<maxLng');
  }
  return [minLat, minLng, maxLat, maxLng];
}

function resolvePreset(name: string | undefined): BBoxTuple {
  const found = name ? PRESETS[name.toLowerCase()] : undefined;
  if (!found) {
    fail(`Preset sconosciuto "${name}". Disponibili: ${Object.keys(PRESETS).join(', ')}`);
  }
  return found;
}

function parseArgs(argv: string[]): CliOptions {
  // npm su Windows/PowerShell a volte rimuove i flag "--xxx" passati dopo
  // "--" e consegna solo i valori. Per questo si accettano tre forme:
  //   --preset milano   |   --preset=milano   |   milano (posizionale)
  const args: string[] = [];
  for (const a of argv) {
    const kv = /^(--[a-z-]+)=(.*)$/.exec(a);
    if (kv) args.push(kv[1], kv[2]);
    else args.push(a);
  }

  let bbox: BBoxTuple | null = null;
  let seedSql: string | null = null;
  let replace = false;
  let split: number | null = null;
  let overpassUrl: string | undefined;
  let cacheDir = DEFAULT_CACHE_DIR;
  let dryRun = false;
  const fromJson: string[] = [];
  const fromCsv: string[] = [];
  const positionals: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--dry-run':
        dryRun = true;
        break;
      case '--bbox':
        bbox = parseBBox(args[++i]);
        break;
      case '--preset':
        bbox = resolvePreset(args[++i]);
        break;
      case '--seed-sql':
        seedSql = args[++i];
        break;
      case '--overpass-url':
        overpassUrl = args[++i];
        break;
      case '--cache-dir':
        cacheDir = args[++i];
        break;
      case '--from-json':
        while (i + 1 < args.length && !args[i + 1].startsWith('--')) {
          fromJson.push(args[++i]);
        }
        break;
      case '--from-csv':
        while (i + 1 < args.length && !args[i + 1].startsWith('--')) {
          fromCsv.push(args[++i]);
        }
        break;
      case '--replace':
        replace = true;
        break;
      case '--split':
        // Valore opzionale: se il prossimo argomento non è un intero
        // positivo si usa il default e non lo si consuma.
        if (i + 1 < args.length && /^\d+$/.test(args[i + 1])) {
          split = Number(args[++i]);
          if (split <= 0) fail('--split richiede un numero di parchi positivo.');
        } else {
          split = DEFAULT_PARKS_PER_PART;
        }
        break;
      default:
        if (arg.startsWith('--')) fail(`Opzione sconosciuta: ${arg}`);
        positionals.push(arg);
    }
  }

  // Fallback posizionale: si riconosce l'intento dal formato del valore.
  for (const p of positionals) {
    const lower = p.toLowerCase();
    if (PRESETS[lower]) bbox = PRESETS[lower];
    else if (BBOX_RE.test(p)) bbox = parseBBox(p);
    else if (lower.endsWith('.sql')) seedSql = p;
    else if (lower.endsWith('.json')) fromJson.push(p);
    else if (lower.endsWith('.csv')) fromCsv.push(p);
    else if (lower === 'dry-run') dryRun = true;
    else if (lower === 'replace') replace = true;
    else if (/^split(=\d+)?$/.test(lower)) {
      const value = lower.split('=')[1];
      split = value ? Number(value) : DEFAULT_PARKS_PER_PART;
      if (split <= 0) fail('split richiede un numero di parchi positivo.');
    }
    else {
      fail(
        `Argomento non riconosciuto: "${p}".\n` +
          `Attesi: un preset (${Object.keys(PRESETS).join(', ')}), un bbox ` +
          'minLat,minLng,maxLat,maxLng, un file .sql (output seed), ' +
          '.json (input Overpass) o .csv (input luoghi).'
      );
    }
  }

  if (!bbox && fromJson.length === 0 && fromCsv.length === 0) {
    fail(
      'Indica un\'area (--bbox o --preset), file Overpass salvati (--from-json)\n' +
        'oppure un CSV di luoghi (--from-csv).\n' +
        `Preset disponibili: ${Object.keys(PRESETS).join(', ')}`
    );
  }
  if (replace && !seedSql) {
    fail('--replace è disponibile solo insieme a --seed-sql.');
  }
  if (split !== null && !seedSql) {
    fail('--split è disponibile solo insieme a --seed-sql.');
  }

  const customOverpass = overpassUrl ?? process.env.OVERPASS_URL;

  return {
    bbox,
    fromJson,
    fromCsv,
    seedSql,
    replace,
    split,
    overpassUrls: customOverpass ? [customOverpass] : OVERPASS_ENDPOINTS,
    cacheDir,
    dryRun,
  };
}

// Divide il bbox in tile per non chiedere a Overpass query enormi.
function tiles(bbox: BBoxTuple): BBoxTuple[] {
  const [minLat, minLng, maxLat, maxLng] = bbox;
  const out: BBoxTuple[] = [];
  for (let lat = minLat; lat < maxLat; lat += MAX_TILE_DEG) {
    for (let lng = minLng; lng < maxLng; lng += MAX_TILE_DEG) {
      out.push([lat, lng, Math.min(lat + MAX_TILE_DEG, maxLat), Math.min(lng + MAX_TILE_DEG, maxLng)]);
    }
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Messaggio d'errore leggibile anche quando il server risponde con HTML.
const shortBody = (text: string): string =>
  text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

async function fetchOverpassFrom(
  url: string,
  query: string,
  attempt = 1
): Promise<OverpassElement[]> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
      // Alcuni mirror restano appesi senza rispondere: timeout esplicito.
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new Error(`Overpass: nessuna risposta entro ${REQUEST_TIMEOUT_MS / 1000}s (${url})`);
    }
    throw new Error(
      `Overpass: errore di rete su ${url} (${err instanceof Error ? err.message : err})`
    );
  }
  if (res.status === 429 || res.status === 504) {
    if (attempt >= 4) throw new Error(`Overpass ${res.status} dopo ${attempt} tentativi`);
    const wait = 2 ** attempt * 5000;
    console.log(`  Overpass ${res.status}: attendo ${wait / 1000}s e riprovo…`);
    await sleep(wait);
    return fetchOverpassFrom(url, query, attempt + 1);
  }
  if (!res.ok) throw new Error(`Overpass ${res.status}: ${shortBody(await res.text())}`);
  const json = (await res.json()) as { elements?: OverpassElement[] };
  return json.elements ?? [];
}

// Prova gli endpoint in ordine: al primo che risponde ci si ferma.
async function fetchOverpass(urls: string[], query: string): Promise<OverpassElement[]> {
  let lastError: unknown;
  for (const [i, url] of urls.entries()) {
    try {
      return await fetchOverpassFrom(url, query);
    } catch (err) {
      lastError = err;
      const next = urls[i + 1];
      if (next) {
        console.warn(
          `  ${err instanceof Error ? err.message : err}\n  Riprovo con il mirror ${next}…`
        );
      }
    }
  }
  throw lastError;
}

// Raccoglie gli elementi Overpass da file locali e/o dalle tile dell'area.
// Ogni tile scaricata finisce subito nella cache su disco: i run
// successivi la saltano e un errore su una tile non butta via le altre.
async function collectElements(
  options: CliOptions
): Promise<{ elements: OverpassElement[]; failedTiles: BBoxTuple[] }> {
  const elements: OverpassElement[] = [];
  const failedTiles: BBoxTuple[] = [];

  for (const file of options.fromJson) {
    const json = JSON.parse(readFileSync(file, 'utf8')) as { elements?: OverpassElement[] };
    console.log(`Letti ${json.elements?.length ?? 0} elementi da ${file}`);
    elements.push(...(json.elements ?? []));
  }

  if (options.bbox) {
    mkdirSync(options.cacheDir, { recursive: true });
    const tileList = tiles(options.bbox);
    console.log(`Interrogo Overpass su ${tileList.length} tile (cache: ${options.cacheDir})…`);
    let mustPause = false;
    for (const [i, tile] of tileList.entries()) {
      const [minLat, minLng, maxLat, maxLng] = tile;
      const label = `${minLat},${minLng},${maxLat},${maxLng}`;
      const cacheFile = join(options.cacheDir, `tile_${label.replace(/[^0-9a-z.-]/gi, '_')}.json`);

      if (existsSync(cacheFile)) {
        const cached = JSON.parse(readFileSync(cacheFile, 'utf8')) as {
          elements?: OverpassElement[];
        };
        console.log(
          `- tile ${i + 1}/${tileList.length}: ${label} → dalla cache (${cached.elements?.length ?? 0} elementi)`
        );
        elements.push(...(cached.elements ?? []));
        continue;
      }

      // Pausa di cortesia solo tra download reali (non per la cache).
      if (mustPause) await sleep(TILE_PAUSE_MS);
      mustPause = true;

      console.log(`- tile ${i + 1}/${tileList.length}: ${label}`);
      try {
        const tileElements = await fetchOverpass(
          options.overpassUrls,
          buildOverpassQuery(minLat, minLng, maxLat, maxLng)
        );
        writeFileSync(cacheFile, JSON.stringify({ elements: tileElements }));
        elements.push(...tileElements);
      } catch (err) {
        failedTiles.push(tile);
        console.error(
          `  ✗ tile non scaricata (${err instanceof Error ? err.message : err}) — proseguo con le altre.`
        );
      }
    }
  }

  return { elements, failedTiles };
}

async function upsertToSupabase(entries: ImportedPark[]): Promise<void> {
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    fail(
      'Servono SUPABASE_URL (o VITE_SUPABASE_URL) e SUPABASE_SERVICE_ROLE_KEY.\n' +
        'In alternativa usa --seed-sql per generare un file da incollare nel SQL Editor.'
    );
  }
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // Upsert a lotti sulla chiave (source, external_source_type,
  // external_source_id): l'import è idempotente e incrementale.
  const BATCH = 200;
  let upserted = 0;
  for (let i = 0; i < entries.length; i += BATCH) {
    const batch = entries.slice(i, i + BATCH);
    const { data, error } = await db
      .from('parks')
      .upsert(
        batch.map((p) => p.row),
        { onConflict: 'source,external_source_type,external_source_id' }
      )
      .select('id, external_source_type, external_source_id');
    if (error) throw new Error(`Upsert parks: ${error.message}`);

    // Riallinea gli attrezzi dei record importati (sostituzione integrale).
    const idByKey = new Map(
      (data ?? []).map((r) => [`${r.external_source_type}/${r.external_source_id}`, r.id])
    );
    const parkIds = (data ?? []).map((r) => r.id);
    const { error: delError } = await db
      .from('park_equipment')
      .delete()
      .in('park_id', parkIds);
    if (delError) throw new Error(`Delete equipment: ${delError.message}`);

    const equipmentRows = batch.flatMap((p) => {
      const parkId = idByKey.get(
        `${p.row.external_source_type}/${p.row.external_source_id}`
      );
      if (!parkId) return [];
      return p.equipment.map((equipmentType) => ({
        park_id: parkId,
        equipment_type: equipmentType,
      }));
    });
    if (equipmentRows.length > 0) {
      const { error: eqError } = await db.from('park_equipment').insert(equipmentRows);
      if (eqError) throw new Error(`Insert equipment: ${eqError.message}`);
    }
    upserted += batch.length;
    console.log(`  upsert ${upserted}/${entries.length}`);
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  const syncedAt = new Date().toISOString();
  const parks = new Map<string, ImportedPark>();
  const { elements, failedTiles } = await collectElements(options);
  for (const el of elements) {
    const normalized = normalizeOverpassElement(el, syncedAt);
    if (normalized) {
      parks.set(
        `${normalized.row.source}/${normalized.row.external_source_type}/${normalized.row.external_source_id}`,
        normalized
      );
    }
  }

  // CSV di luoghi: si somma (e deduplica) con gli eventuali dati Overpass.
  for (const file of options.fromCsv) {
    const imported = normalizeCsv(readFileSync(file, 'utf8'), syncedAt);
    console.log(`Letti ${imported.length} luoghi validi da ${file}`);
    for (const park of imported) {
      parks.set(
        `${park.row.source}/${park.row.external_source_type}/${park.row.external_source_id}`,
        park
      );
    }
  }

  console.log(`Trovati ${parks.size} parchi normalizzati.`);
  const entries = [...parks.values()];

  const reportFailures = () => {
    if (failedTiles.length === 0) return;
    console.warn('');
    console.warn(`⚠ ${failedTiles.length} tile NON scaricate (Overpass sovraccarico):`);
    for (const [a, b, c, d] of failedTiles) console.warn(`  - ${a},${b},${c},${d}`);
    console.warn(
      'Rilancia LO STESSO comando tra qualche minuto: le tile già scaricate\n' +
        'sono in cache e verranno saltate, si riproveranno solo quelle mancanti.'
    );
  };

  if (options.dryRun) {
    for (const { row, equipment } of entries) {
      console.log(
        `  ${row.external_source_type}/${row.external_source_id} · ${row.name}` +
          ` (${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)})` +
          (equipment.length ? ` [${equipment.join(', ')}]` : '')
      );
    }
    reportFailures();
    return;
  }
  if (entries.length === 0) {
    reportFailures();
    return;
  }

  if (options.seedSql) {
    mkdirSync(dirname(options.seedSql), { recursive: true });
    if (options.split !== null) {
      const parts = buildSeedSqlParts(entries, syncedAt, {
        replaceImported: options.replace,
        parksPerPart: options.split,
      });
      // Le parti di run precedenti (possibilmente in numero diverso)
      // vanno rimosse: file .partNN.sql orfani confonderebbero l'ordine.
      const dir = dirname(options.seedSql);
      const base = basename(options.seedSql).replace(/\.sql$/i, '');
      const partRe = new RegExp(
        `^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.part\\d+\\.sql$`,
        'i'
      );
      for (const file of readdirSync(dir)) {
        if (partRe.test(file)) unlinkSync(join(dir, file));
      }
      const width = String(parts.length).length;
      const files = parts.map((_, i) =>
        join(dir, `${base}.part${String(i + 1).padStart(width, '0')}.sql`)
      );
      parts.forEach((sql, i) => writeFileSync(files[i], sql));
      console.log(`Seed scritto in ${parts.length} parti:`);
      for (const file of files) console.log(`  - ${file}`);
      console.log(
        'Incollale nel SQL Editor di Supabase UNA ALLA VOLTA, in ordine' +
          ' (richiede la migrazione 20260728000000_sportlands_init.sql già eseguita).'
      );
    } else {
      writeFileSync(
        options.seedSql,
        buildSeedSql(entries, syncedAt, { replaceImported: options.replace })
      );
      console.log(
        `Seed scritto in ${options.seedSql}: incollalo nel SQL Editor di Supabase` +
          ' (richiede la migrazione 20260728000000_sportlands_init.sql già eseguita).'
      );
    }
    if (options.replace) {
      console.warn(
        'MODALITÀ RISCRITTURA: eseguendo il seed verranno ELIMINATI i parchi' +
          ' importati assenti dal file (i parchi creati dagli utenti restano).'
      );
    }
    if (failedTiles.length > 0) {
      console.warn(
        'Il seed è PARZIALE (vedi tile mancanti sotto): è comunque sicuro eseguirlo,' +
          ' e potrai rigenerarlo completo dopo aver recuperato le tile.'
      );
    }
  } else {
    await upsertToSupabase(entries);
    console.log('Import completato.');
  }
  if (entries.some((p) => p.row.source === 'openstreetmap')) {
    console.log('Dati © OpenStreetMap contributors (ODbL).');
  }
  reportFailures();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
