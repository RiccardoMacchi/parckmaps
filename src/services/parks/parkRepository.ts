import { supabase } from '@/services/supabase';
import type {
  BBox,
  Park,
  ParkDraft,
  ParkFilters,
  ParkPhoto,
  ParkReportReason,
  ParkVerificationStatus,
  SportType,
} from '@/types/parks';
import { parseSports, serializeSports, toSportSlug } from '@/utils/sports';
import { processParkPhoto } from './photoProcessing';

// =====================================================================
// ParkRepository — accesso dati dei parchi su Supabase (Postgres + RLS).
// Equivalenza con gli endpoint REST di progetto:
//   GET  /parks?bbox=…            → searchInBBox (RPC parks_in_bbox)
//   GET  /parks/nearby?lat=…      → searchNearby (RPC parks_nearby)
//   GET  /parks/:id               → getPark
//   POST /parks                   → createPark
//   PATCH /parks/:id              → updatePark
//   POST/DELETE /parks/:id/favorite → addFavorite / removeFavorite
//   POST /parks/:id/photos        → uploadPhoto
//   POST /parks/:id/reports       → createReport
//   POST /admin/parks/:id/verify  → adminVerifyPark (RPC)
// Le autorizzazioni sono applicate lato backend dalle policy RLS.
// =====================================================================

const PHOTO_BUCKET = 'park-photos';
const SIGNED_URL_TTL_S = 3600;

// Riga della tabella parks (snake_case) come arriva da PostgREST.
interface ParkRow {
  id: string;
  name: string;
  slug: string | null;
  latitude: number;
  longitude: number;
  address: string | null;
  city: string | null;
  region: string | null;
  country_code: string | null;
  description: string | null;
  source: Park['source'];
  external_source_type: string | null;
  external_source_id: string | null;
  external_tags: Record<string, string> | null;
  // Sport in testo libero: interpretato in SportType[] via parseSports.
  sports: string | null;
  verification_status: Park['verificationStatus'];
  visibility: Park['visibility'];
  access_type: Park['accessType'];
  surface_type: Park['surfaceType'];
  lighting: boolean | null;
  opening_hours: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  last_verified_at: string | null;
  last_synced_at: string | null;
}

interface SearchResultRow {
  park: ParkRow;
  distance_m: number | null;
}

function mapPark(row: ParkRow, distanceM?: number | null): Park {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug ?? undefined,
    latitude: row.latitude,
    longitude: row.longitude,
    address: row.address ?? undefined,
    city: row.city ?? undefined,
    region: row.region ?? undefined,
    countryCode: row.country_code ?? undefined,
    description: row.description ?? undefined,
    source: row.source,
    externalSourceType: row.external_source_type ?? undefined,
    externalSourceId: row.external_source_id ?? undefined,
    externalTags: row.external_tags ?? undefined,
    sportTypes: parseSports(row.sports),
    verificationStatus: row.verification_status,
    visibility: row.visibility,
    accessType: row.access_type ?? 'unknown',
    surfaceType: row.surface_type ?? 'unknown',
    lighting: row.lighting ?? undefined,
    openingHours: row.opening_hours ?? undefined,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastVerifiedAt: row.last_verified_at ?? undefined,
    lastSyncedAt: row.last_synced_at ?? undefined,
    distanceM: distanceM ?? undefined,
  };
}

class ParksDisabledError extends Error {
  constructor() {
    super('Supabase non configurato: la sezione Parchi richiede il backend cloud.');
    this.name = 'ParksDisabledError';
  }
}

function client() {
  if (!supabase) throw new ParksDisabledError();
  return supabase;
}

// Il filtro sport è applicato lato client (vedi ParksPage): la colonna
// `sports` è testo libero e il matching passa da parseSports.
const filterParams = (filters: ParkFilters) => ({
  access_filter: filters.accessType ?? null,
  lighting_filter: filters.lighting ?? null,
});

export interface ParkRepository {
  searchInBBox(bbox: BBox, filters: ParkFilters, signal?: AbortSignal): Promise<Park[]>;
  searchNearby(
    lat: number,
    lng: number,
    radiusM: number,
    filters: ParkFilters,
    signal?: AbortSignal
  ): Promise<Park[]>;
  getPark(id: string): Promise<Park | null>;
  createPark(draft: ParkDraft): Promise<Park>;
  updatePark(id: string, draft: Partial<ParkDraft>): Promise<void>;
  listFavoriteIds(): Promise<string[]>;
  listFavoriteParks(): Promise<Park[]>;
  listSportCatalog(): Promise<SportType[]>;
  addFavorite(parkId: string): Promise<void>;
  removeFavorite(parkId: string): Promise<void>;
  listPhotos(parkId: string): Promise<ParkPhoto[]>;
  uploadPhoto(parkId: string, file: File): Promise<void>;
  createReport(parkId: string, reason: ParkReportReason, details?: string): Promise<void>;
  adminVerifyPark(parkId: string, status: ParkVerificationStatus): Promise<void>;
  isParkAdmin(): Promise<boolean>;
}

export class SupabaseParkRepository implements ParkRepository {
  async searchInBBox(
    bbox: BBox,
    filters: ParkFilters,
    signal?: AbortSignal
  ): Promise<Park[]> {
    let query = client().rpc('parks_in_bbox', {
      min_lat: bbox.minLat,
      min_lng: bbox.minLng,
      max_lat: bbox.maxLat,
      max_lng: bbox.maxLng,
      ...filterParams(filters),
    });
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data as SearchResultRow[]).map((r) => mapPark(r.park, r.distance_m));
  }

  async searchNearby(
    lat: number,
    lng: number,
    radiusM: number,
    filters: ParkFilters,
    signal?: AbortSignal
  ): Promise<Park[]> {
    let query = client().rpc('parks_nearby', {
      in_lat: lat,
      in_lng: lng,
      radius_m: radiusM,
      ...filterParams(filters),
    });
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data as SearchResultRow[]).map((r) => mapPark(r.park, r.distance_m));
  }

  async getPark(id: string): Promise<Park | null> {
    const { data, error } = await client()
      .from('parks')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return mapPark(data as ParkRow);
  }

  async createPark(draft: ParkDraft): Promise<Park> {
    const db = client();
    const { data: auth } = await db.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) throw new Error('Devi essere autenticato per aggiungere un parco.');

    const { data, error } = await db
      .from('parks')
      .insert({
        name: draft.name.trim(),
        latitude: draft.latitude,
        longitude: draft.longitude,
        address: draft.address?.trim() || null,
        city: draft.city?.trim() || null,
        description: draft.description?.trim() || null,
        source: 'user',
        verification_status: 'pending',
        visibility: draft.visibility,
        access_type: draft.accessType,
        surface_type: draft.surfaceType,
        sports: serializeSports(draft.sportTypes),
        lighting: draft.lighting ?? null,
        opening_hours: draft.openingHours?.trim() || null,
        created_by: userId,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapPark(data as ParkRow);
  }

  async updatePark(id: string, draft: Partial<ParkDraft>): Promise<void> {
    const db = client();
    const patch: Record<string, unknown> = {};
    if (draft.name !== undefined) patch.name = draft.name.trim();
    if (draft.latitude !== undefined) patch.latitude = draft.latitude;
    if (draft.longitude !== undefined) patch.longitude = draft.longitude;
    if (draft.address !== undefined) patch.address = draft.address?.trim() || null;
    if (draft.city !== undefined) patch.city = draft.city?.trim() || null;
    if (draft.description !== undefined) patch.description = draft.description?.trim() || null;
    if (draft.visibility !== undefined) patch.visibility = draft.visibility;
    if (draft.accessType !== undefined) patch.access_type = draft.accessType;
    if (draft.surfaceType !== undefined) patch.surface_type = draft.surfaceType;
    if (draft.sportTypes !== undefined) patch.sports = serializeSports(draft.sportTypes);
    if (draft.lighting !== undefined) patch.lighting = draft.lighting ?? null;
    if (draft.openingHours !== undefined)
      patch.opening_hours = draft.openingHours?.trim() || null;

    if (Object.keys(patch).length > 0) {
      const { error } = await db.from('parks').update(patch).eq('id', id);
      if (error) throw new Error(error.message);
    }
  }

  async listFavoriteIds(): Promise<string[]> {
    const { data, error } = await client().from('park_favorites').select('park_id');
    if (error) throw new Error(error.message);
    return (data as Array<{ park_id: string }>).map((r) => r.park_id);
  }

  // Catalogo GLOBALE degli sport presenti nel DB (per i filtri): tutti gli
  // slug distinti, indipendenti dall'area visibile sulla mappa. Preferisce
  // l'RPC (estrazione lato DB, scala coi dati); se non è ancora presente,
  // ripiega leggendo la sola colonna `sports` e normalizzando lato client.
  async listSportCatalog(): Promise<SportType[]> {
    const db = client();
    const slugs = new Set<SportType>();

    const rpc = await db.rpc('parks_sport_catalog');
    if (!rpc.error && Array.isArray(rpc.data)) {
      for (const row of rpc.data as Array<{ sport: string | null }>) {
        const slug = toSportSlug(row.sport ?? '');
        if (slug) slugs.add(slug);
      }
      return Array.from(slugs);
    }

    // Fallback senza RPC: legge la colonna sports (fino al limite PostgREST)
    // e la interpreta con lo stesso parser dei luoghi.
    const { data, error } = await db
      .from('parks')
      .select('sports')
      .not('sports', 'is', null);
    if (error) throw new Error(error.message);
    for (const row of data as Array<{ sports: string | null }>) {
      for (const slug of parseSports(row.sports)) slugs.add(slug);
    }
    return Array.from(slugs);
  }

  // Luoghi preferiti con i dettagli completi (per la pagina profilo).
  // Due passi (id → righe parks) per non dipendere dal rilevamento della
  // relazione FK lato PostgREST.
  async listFavoriteParks(): Promise<Park[]> {
    const db = client();
    const ids = await this.listFavoriteIds();
    if (ids.length === 0) return [];
    const { data, error } = await db.from('parks').select('*').in('id', ids);
    if (error) throw new Error(error.message);
    return (data as ParkRow[]).map((row) => mapPark(row));
  }

  async addFavorite(parkId: string): Promise<void> {
    const db = client();
    const { data: auth } = await db.auth.getUser();
    if (!auth.user) throw new Error('Devi essere autenticato.');
    const { error } = await db
      .from('park_favorites')
      .upsert({ user_id: auth.user.id, park_id: parkId });
    if (error) throw new Error(error.message);
  }

  async removeFavorite(parkId: string): Promise<void> {
    const { error } = await client().from('park_favorites').delete().eq('park_id', parkId);
    if (error) throw new Error(error.message);
  }

  async listPhotos(parkId: string): Promise<ParkPhoto[]> {
    const db = client();
    const { data, error } = await db
      .from('park_photos')
      .select('*')
      .eq('park_id', parkId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    const rows = data as Array<{
      id: string;
      park_id: string;
      storage_path: string;
      thumbnail_path: string | null;
      uploaded_by: string | null;
      moderation_status: ParkPhoto['moderationStatus'];
      created_at: string;
    }>;
    if (rows.length === 0) return [];

    // Bucket privato: si risolvono URL firmati in blocco (no 1 chiamata/foto).
    const paths = rows.flatMap((r) =>
      r.thumbnail_path ? [r.storage_path, r.thumbnail_path] : [r.storage_path]
    );
    const { data: signed } = await db.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL_S);
    const urlByPath = new Map<string, string>();
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
    }

    return rows.map((r) => ({
      id: r.id,
      parkId: r.park_id,
      storagePath: r.storage_path,
      thumbnailPath: r.thumbnail_path ?? undefined,
      uploadedBy: r.uploaded_by ?? undefined,
      moderationStatus: r.moderation_status,
      createdAt: r.created_at,
      url: urlByPath.get(r.storage_path),
      thumbnailUrl: r.thumbnail_path ? urlByPath.get(r.thumbnail_path) : undefined,
    }));
  }

  async uploadPhoto(parkId: string, file: File): Promise<void> {
    const db = client();
    const { data: auth } = await db.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) throw new Error('Devi essere autenticato.');

    // Compressione + thumbnail + rimozione EXIF, tutto client-side.
    const processed = await processParkPhoto(file);
    const baseName = crypto.randomUUID();
    const fullPath = `${userId}/${parkId}/${baseName}.jpg`;
    const thumbPath = `${userId}/${parkId}/${baseName}_thumb.jpg`;

    const { error: fullError } = await db.storage
      .from(PHOTO_BUCKET)
      .upload(fullPath, processed.full, { contentType: 'image/jpeg' });
    if (fullError) throw new Error(fullError.message);
    const { error: thumbError } = await db.storage
      .from(PHOTO_BUCKET)
      .upload(thumbPath, processed.thumbnail, { contentType: 'image/jpeg' });
    if (thumbError) throw new Error(thumbError.message);

    const { error } = await db.from('park_photos').insert({
      park_id: parkId,
      storage_path: fullPath,
      thumbnail_path: thumbPath,
      uploaded_by: userId,
      moderation_status: 'pending',
    });
    if (error) throw new Error(error.message);
  }

  async createReport(
    parkId: string,
    reason: ParkReportReason,
    details?: string
  ): Promise<void> {
    const db = client();
    const { data: auth } = await db.auth.getUser();
    if (!auth.user) throw new Error('Devi essere autenticato.');
    const { error } = await db.from('park_reports').insert({
      park_id: parkId,
      user_id: auth.user.id,
      reason,
      details: details?.trim() || null,
    });
    if (error) throw new Error(error.message);
  }

  async adminVerifyPark(parkId: string, status: ParkVerificationStatus): Promise<void> {
    const { error } = await client().rpc('admin_verify_park', {
      target_park_id: parkId,
      new_status: status,
    });
    if (error) throw new Error(error.message);
  }

  async isParkAdmin(): Promise<boolean> {
    const { data, error } = await client().rpc('is_park_admin');
    if (error) throw new Error(error.message);
    return data === true;
  }
}

export const parkRepository: ParkRepository = new SupabaseParkRepository();
