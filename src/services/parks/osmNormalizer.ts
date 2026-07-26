import type {
  EquipmentType,
  ParkAccessType,
  ParkSurfaceType,
} from '@/types/parks';

// =====================================================================
// Normalizzazione degli elementi Overpass/OSM nel modello interno.
// Modulo puro (niente Supabase, niente browser): usato dallo script di
// import (scripts/importParks.ts) e coperto da test unitari.
// =====================================================================

export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

// Riga pronta per l'upsert nella tabella `parks` (snake_case = colonne DB).
// Condivisa dagli import OSM (Overpass) e CSV (vedi placesCsv.ts).
export interface ImportedParkRow {
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  country_code?: string;
  description?: string;
  source: 'openstreetmap' | 'google';
  external_source_type: 'node' | 'way' | 'relation' | 'place';
  external_source_id: string;
  external_tags: Record<string, string>;
  // 'pending' per i luoghi importati con nome placeholder: da verificare.
  verification_status: 'verified' | 'pending';
  visibility: 'public';
  access_type: ParkAccessType;
  surface_type: ParkSurfaceType;
  lighting?: boolean;
  opening_hours?: string;
  last_synced_at: string;
}

export interface ImportedPark {
  row: ImportedParkRow;
  equipment: EquipmentType[];
}

// Mapping fitness_station=* / fitness_station:*=yes → enum interno.
const OSM_EQUIPMENT: Record<string, EquipmentType> = {
  horizontal_bar: 'pull_up_bar',
  'pull-up': 'pull_up_bar',
  pullup: 'pull_up_bar',
  high_bar: 'pull_up_bar',
  parallel_bars: 'parallel_bars',
  low_horizontal_bar: 'low_bar',
  horizontal_ladder: 'monkey_bars',
  monkey_bars: 'monkey_bars',
  rings: 'rings',
  wall_bars: 'wall_bars',
  slant_board: 'ab_bench',
  'sit-up': 'ab_bench',
  situp: 'ab_bench',
  abdominal: 'ab_bench',
  dip_bar: 'dip_station',
  dip_bars: 'dip_station',
  'push-up': 'push_up_bars',
  pushup: 'push_up_bars',
  push_up_bars: 'push_up_bars',
  pole: 'human_flag_pole',
  climbing_pole: 'human_flag_pole',
  squat: 'squat_station',
  box: 'other',
  beam: 'other',
  ladder: 'other',
  stretch_bars: 'other',
};

// Estrae gli attrezzi dai tag OSM (`fitness_station=a;b` e
// `fitness_station:xxx=yes`), deduplicati e nell'ordine di scoperta.
export function equipmentFromTags(tags: Record<string, string>): EquipmentType[] {
  const found = new Set<EquipmentType>();
  const add = (raw: string) => {
    const mapped = OSM_EQUIPMENT[raw.trim().toLowerCase()];
    if (mapped) found.add(mapped);
  };
  (tags.fitness_station ?? '').split(';').filter(Boolean).forEach(add);
  for (const [key, value] of Object.entries(tags)) {
    if (key.startsWith('fitness_station:') && value === 'yes') {
      add(key.slice('fitness_station:'.length));
    }
  }
  return [...found];
}

export function surfaceFromTags(tags: Record<string, string>): ParkSurfaceType {
  const surface = (tags.surface ?? '').toLowerCase();
  if (!surface) return 'unknown';
  if (/rubber|tartan|synthetic/.test(surface)) return 'rubber';
  if (/grass|earth|dirt|ground/.test(surface)) return 'grass';
  if (/sand/.test(surface)) return 'sand';
  if (/concrete|asphalt|pav|stone|brick/.test(surface)) return 'concrete';
  if (/gravel|pebble/.test(surface)) return 'gravel';
  if (/wood|bark|chips/.test(surface)) return 'wood';
  return 'other';
}

export function accessFromTags(tags: Record<string, string>): ParkAccessType {
  if (tags.fee === 'yes') return 'paid';
  const access = (tags.access ?? '').toLowerCase();
  if (['private', 'no', 'customers', 'permit'].includes(access)) return 'restricted';
  if (['yes', 'public', 'permissive', ''].includes(access)) {
    return access ? 'free' : 'unknown';
  }
  return 'unknown';
}

// Tag OSM che vale la pena conservare in external_tags (audit/debug).
const KEPT_TAG_PREFIXES = ['fitness_station', 'sport', 'leisure', 'surface', 'lit', 'access', 'fee', 'opening_hours', 'name', 'addr:', 'operator', 'wheelchair'];

function keepUsefulTags(tags: Record<string, string>): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const [key, value] of Object.entries(tags)) {
    if (KEPT_TAG_PREFIXES.some((p) => key === p || key.startsWith(p))) {
      kept[key] = value;
    }
  }
  return kept;
}

// Converte un elemento Overpass in un parco normalizzato.
// Ritorna null per gli elementi inutilizzabili (senza coordinate).
export function normalizeOverpassElement(
  el: OverpassElement,
  syncedAt: string = new Date().toISOString()
): ImportedPark | null {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat === undefined || lon === undefined) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;

  const tags = el.tags ?? {};
  // Il DB richiede char_length(name) >= 2: nomi vuoti o tipo "." cadono
  // sul fallback come se il tag mancasse.
  const name =
    [tags.name, tags['name:it'], tags['name:en']]
      .map((n) => n?.trim())
      .find((n) => n && n.length >= 2) ?? 'Calisthenics park';

  const street = tags['addr:street'];
  const houseNumber = tags['addr:housenumber'];
  const address = street ? [street, houseNumber].filter(Boolean).join(' ') : undefined;

  return {
    row: {
      name: name.slice(0, 120),
      latitude: lat,
      longitude: lon,
      address,
      city: tags['addr:city'],
      country_code: tags['addr:country']?.toUpperCase().slice(0, 2),
      description: tags.description?.slice(0, 2000),
      source: 'openstreetmap',
      external_source_type: el.type,
      external_source_id: String(el.id),
      external_tags: keepUsefulTags(tags),
      verification_status: 'verified',
      visibility: 'public',
      access_type: accessFromTags(tags),
      surface_type: surfaceFromTags(tags),
      lighting: tags.lit === 'yes' ? true : tags.lit === 'no' ? false : undefined,
      opening_hours: tags.opening_hours,
      last_synced_at: syncedAt,
    },
    equipment: equipmentFromTags(tags),
  };
}

// Query Overpass QL per un bounding box: fitness station, calisthenics
// e pitch dedicati. I tag `sport` sono spesso liste separate da ";"
// (es. "fitness;calisthenics"): si usa il match regex, non l'uguaglianza.
// `out center` fornisce il centroide di way/relation.
export function buildOverpassQuery(
  minLat: number,
  minLng: number,
  maxLat: number,
  maxLng: number
): string {
  const bbox = `${minLat},${minLng},${maxLat},${maxLng}`;
  return `[out:json][timeout:120];
(
  nwr["leisure"="fitness_station"](${bbox});
  nwr["sport"~"calisthenics"](${bbox});
  nwr["leisure"="pitch"]["sport"~"fitness"](${bbox});
);
out center tags;`;
}
