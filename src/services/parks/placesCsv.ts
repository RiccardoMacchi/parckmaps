import type { ParkAccessType } from '@/types/parks';
import type { ImportedPark } from './osmNormalizer';

// =====================================================================
// Import da CSV di luoghi (export esterno, colonne fisse) verso il
// modello interno dei parchi. Modulo puro (niente I/O): usato dallo
// script di import e coperto da test unitari.
//
// Colonne attese (header obbligatorio, ordine libero):
//   Name, Latitude, Longitude, Access, Type, Address, City, Province,
//   Region, PostalCode, PhotoRef, PhotosCount, Status, MapsLink, Source
//
// Le colonne senza equivalente diretto nella tabella parks finiscono in
// external_tags (audit/estensioni future). PhotoRef viene RIMOSSO
// automaticamente: i riferimenti foto di terze parti richiedono chiavi
// API dedicate e vincoli d'uso propri; l'app mostra al suo posto un
// placeholder illustrativo (parco o palestra, in base alla categoria).
// =====================================================================

// Parser CSV minimale ma corretto (RFC 4180): campi tra virgolette con
// virgole, doppi apici raddoppiati e a-capo interni.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    // Righe completamente vuote (es. newline finale) vengono ignorate.
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      pushField();
    } else if (ch === '\n') {
      pushRow();
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) pushRow();
  return rows;
}

// Trasforma il CSV in record header → valore (header case-insensitive).
export function csvRecords(text: string): Array<Record<string, string>> {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((cells) => {
    const rec: Record<string, string> = {};
    header.forEach((key, i) => {
      rec[key] = (cells[i] ?? '').trim();
    });
    return rec;
  });
}

const accessFromCsv = (raw: string): ParkAccessType => {
  const v = raw.toLowerCase();
  if (v === 'private' || v === 'restricted') return 'restricted';
  if (v === 'public' || v === 'free') return 'free';
  if (v === 'paid') return 'paid';
  return 'unknown';
};

// Identificatore stabile del luogo, in ordine di preferenza:
// place ID (da PhotoRef "places/<ID>/photos/…"), cid dal MapsLink,
// altrimenti coordinate arrotondate (ultima spiaggia, ma deterministica).
const externalIdFromCsv = (rec: Record<string, string>): string => {
  const fromPhoto = /^places\/([^/]+)\//.exec(rec.photoref ?? '');
  if (fromPhoto) return fromPhoto[1];
  const fromLink = /[?&]cid=(\d+)/.exec(rec.mapslink ?? '');
  if (fromLink) return `cid:${fromLink[1]}`;
  const lat = Number(rec.latitude);
  const lng = Number(rec.longitude);
  return `coord:${lat.toFixed(6)},${lng.toFixed(6)}`;
};

// Converte un record CSV in un parco normalizzato.
// Ritorna null per le righe inutilizzabili (senza nome/coordinate) e
// per i luoghi non operativi (Status diverso da OPERATIONAL).
export function normalizeCsvRecord(
  rec: Record<string, string>,
  syncedAt: string = new Date().toISOString()
): ImportedPark | null {
  // Il DB richiede char_length(name) >= 2: ai nomi spazzatura dell'export
  // (es. ".") si sostituisce un placeholder con la città quando c'è, e il
  // parco entra come 'pending' — visibile in app ma da verificare.
  const rawName = (rec.name ?? '').trim();
  const hasValidName = rawName.length >= 2;
  // Coordinate vuote: Number('') vale 0, non un parco in mezzo all'oceano.
  const latitude = rec.latitude ? Number(rec.latitude) : Number.NaN;
  const longitude = rec.longitude ? Number(rec.longitude) : Number.NaN;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const status = (rec.status ?? '').toUpperCase();
  if (status && status !== 'OPERATIONAL') return null;

  const external_tags: Record<string, string> = {};
  const keep = (key: string, value: string | undefined) => {
    if (value) external_tags[key] = value;
  };
  keep('category', rec.type);
  keep('province', rec.province);
  keep('region', rec.region);
  keep('postal_code', rec.postalcode);
  keep('status', rec.status);
  keep('maps_link', rec.mapslink);
  keep('import_source', rec.source);
  // PhotoRef e PhotosCount NON vengono salvati: il riferimento foto
  // resta utile solo per estrarre il place ID (vedi externalIdFromCsv).

  const address = rec.address || undefined;
  const name = hasValidName
    ? rawName
    : rec.city
      ? `Calisthenics Park ${rec.city}`
      : 'Calisthenics Park';

  return {
    row: {
      name: name.slice(0, 120),
      latitude,
      longitude,
      address,
      city: rec.city || undefined,
      country_code: address && /italia\s*$/i.test(address) ? 'IT' : undefined,
      source: 'google',
      external_source_type: 'place',
      external_source_id: externalIdFromCsv(rec),
      external_tags,
      verification_status: hasValidName ? 'verified' : 'pending',
      visibility: 'public',
      access_type: accessFromCsv(rec.access ?? ''),
      surface_type: 'unknown',
      last_synced_at: syncedAt,
    },
    // Il CSV non descrive gli attrezzi: si parte vuoti, li aggiungono
    // utenti (proposta) e moderatori (conferma/aggiunta diretta).
    equipment: [],
  };
}

// Normalizza l'intero contenuto di un file CSV.
export function normalizeCsv(
  text: string,
  syncedAt: string = new Date().toISOString()
): ImportedPark[] {
  return csvRecords(text)
    .map((rec) => normalizeCsvRecord(rec, syncedAt))
    .filter((p): p is ImportedPark => p !== null);
}
