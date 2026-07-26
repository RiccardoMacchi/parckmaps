// =====================================================================
// GeocodingProvider — ricerca di città/indirizzi per centrare la mappa.
// Provider di default: Nominatim (OpenStreetMap), senza API key.
// Adapter Google Places (New) opzionale, isolato e disattivato di
// default: si abilita con VITE_GOOGLE_PLACES_ENABLED=true + API key.
// =====================================================================

export interface GeocodingResult {
  label: string;
  latitude: number;
  longitude: number;
  // Riferimento esterno (es. Google Place ID) conservato solo come id.
  externalRef?: string;
}

export interface GeocodingProvider {
  search(query: string, signal?: AbortSignal): Promise<GeocodingResult[]>;
}

// ------------------------ Nominatim (default) ------------------------
// Policy Nominatim: max 1 req/s, User-Agent identificativo, no bulk.
// Le ricerche partono solo su submit esplicito dell'utente.
export class NominatimAdapter implements GeocodingProvider {
  private endpoint = 'https://nominatim.openstreetmap.org/search';

  async search(query: string, signal?: AbortSignal): Promise<GeocodingResult[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const url = `${this.endpoint}?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    const data = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
    }>;
    return data
      .map((r) => ({
        label: r.display_name,
        latitude: Number(r.lat),
        longitude: Number(r.lon),
      }))
      .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));
  }
}

// --------------------- Google Places (opzionale) ---------------------
// Usa Places API (New) con field mask minimale. Non persistiamo dati
// Google: il risultato serve solo a centrare la mappa; l'eventuale
// Place ID può essere conservato come riferimento esterno.
export class GooglePlacesAdapter implements GeocodingProvider {
  constructor(private apiKey: string) {}

  async search(query: string, signal?: AbortSignal): Promise<GeocodingResult[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.apiKey,
        // Field mask minimale: solo ciò che serve, come richiesto dai ToS.
        'X-Goog-FieldMask': 'places.id,places.displayName,places.location',
      },
      body: JSON.stringify({ textQuery: q, maxResultCount: 5 }),
    });
    if (!res.ok) throw new Error(`Google Places ${res.status}`);
    const data = (await res.json()) as {
      places?: Array<{
        id: string;
        displayName?: { text?: string };
        location?: { latitude?: number; longitude?: number };
      }>;
    };
    return (data.places ?? [])
      .filter((p) => p.location?.latitude !== undefined)
      .map((p) => ({
        label: p.displayName?.text ?? q,
        latitude: p.location!.latitude!,
        longitude: p.location!.longitude!,
        externalRef: p.id,
      }));
  }
}

// Feature flag: Google è attivo solo se esplicitamente configurato.
const googleEnabled =
  import.meta.env.VITE_GOOGLE_PLACES_ENABLED === 'true' &&
  Boolean(import.meta.env.VITE_GOOGLE_PLACES_API_KEY);

export const geocodingProvider: GeocodingProvider = googleEnabled
  ? new GooglePlacesAdapter(import.meta.env.VITE_GOOGLE_PLACES_API_KEY as string)
  : new NominatimAdapter();
