import { supabase } from '@/services/supabase';
import type {
  BBox,
  EquipmentType,
  Park,
  ParkDraft,
  ParkEquipmentSuggestion,
  ParkFilters,
  ParkPhoto,
  ParkReportReason,
  ParkVerificationStatus,
  SportType,
} from '@/types/parks';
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
  sport_types: SportType[] | null;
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
  equipment_types: EquipmentType[] | null;
  distance_m: number | null;
}

function mapPark(
  row: ParkRow,
  equipment: EquipmentType[] = [],
  distanceM?: number | null
): Park {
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
    sportTypes: row.sport_types ?? [],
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
    equipmentTypes: equipment,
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

const filterParams = (filters: ParkFilters) => ({
  sport_filter: filters.sports.length > 0 ? filters.sports : null,
  equipment_filter: filters.equipment.length > 0 ? filters.equipment : null,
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
  addFavorite(parkId: string): Promise<void>;
  removeFavorite(parkId: string): Promise<void>;
  listPhotos(parkId: string): Promise<ParkPhoto[]>;
  uploadPhoto(parkId: string, file: File): Promise<void>;
  createReport(parkId: string, reason: ParkReportReason, details?: string): Promise<void>;
  adminVerifyPark(parkId: string, status: ParkVerificationStatus): Promise<void>;
  // Attrezzi: proposta utente + moderazione a un click.
  isParkAdmin(): Promise<boolean>;
  listEquipmentSuggestions(parkId: string): Promise<ParkEquipmentSuggestion[]>;
  suggestEquipment(parkId: string, equipment: EquipmentType): Promise<void>;
  reviewEquipmentSuggestion(suggestionId: string, approve: boolean): Promise<void>;
  adminAddEquipment(parkId: string, equipment: EquipmentType): Promise<void>;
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
    return (data as SearchResultRow[]).map((r) =>
      mapPark(r.park, r.equipment_types ?? [], r.distance_m)
    );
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
    return (data as SearchResultRow[]).map((r) =>
      mapPark(r.park, r.equipment_types ?? [], r.distance_m)
    );
  }

  async getPark(id: string): Promise<Park | null> {
    const { data, error } = await client()
      .from('parks')
      .select('*, park_equipment(equipment_type)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const { park_equipment, ...row } = data as ParkRow & {
      park_equipment: Array<{ equipment_type: EquipmentType }>;
    };
    return mapPark(row, park_equipment?.map((e) => e.equipment_type) ?? []);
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
        sport_types: draft.sportTypes.length > 0 ? draft.sportTypes : ['other'],
        lighting: draft.lighting ?? null,
        opening_hours: draft.openingHours?.trim() || null,
        created_by: userId,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const row = data as ParkRow;

    if (draft.equipment.length > 0) {
      const { error: eqError } = await db.from('park_equipment').insert(
        draft.equipment.map((equipmentType) => ({
          park_id: row.id,
          equipment_type: equipmentType,
        }))
      );
      if (eqError) throw new Error(eqError.message);
    }
    return mapPark(row, draft.equipment);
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
    if (draft.sportTypes !== undefined)
      patch.sport_types = draft.sportTypes.length > 0 ? draft.sportTypes : ['other'];
    if (draft.lighting !== undefined) patch.lighting = draft.lighting ?? null;
    if (draft.openingHours !== undefined)
      patch.opening_hours = draft.openingHours?.trim() || null;

    if (Object.keys(patch).length > 0) {
      const { error } = await db.from('parks').update(patch).eq('id', id);
      if (error) throw new Error(error.message);
    }

    if (draft.equipment !== undefined) {
      // Sostituzione integrale: set desiderato = stato finale.
      const { error: delError } = await db.from('park_equipment').delete().eq('park_id', id);
      if (delError) throw new Error(delError.message);
      if (draft.equipment.length > 0) {
        const { error: insError } = await db.from('park_equipment').insert(
          draft.equipment.map((equipmentType) => ({
            park_id: id,
            equipment_type: equipmentType,
          }))
        );
        if (insError) throw new Error(insError.message);
      }
    }
  }

  async listFavoriteIds(): Promise<string[]> {
    const { data, error } = await client().from('park_favorites').select('park_id');
    if (error) throw new Error(error.message);
    return (data as Array<{ park_id: string }>).map((r) => r.park_id);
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

  async listEquipmentSuggestions(parkId: string): Promise<ParkEquipmentSuggestion[]> {
    const { data, error } = await client()
      .from('park_equipment_suggestions')
      .select('id, park_id, equipment_type, status, suggested_by, created_at')
      .eq('park_id', parkId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (
      data as Array<{
        id: string;
        park_id: string;
        equipment_type: EquipmentType;
        status: ParkEquipmentSuggestion['status'];
        suggested_by: string | null;
        created_at: string;
      }>
    ).map((r) => ({
      id: r.id,
      parkId: r.park_id,
      equipmentType: r.equipment_type,
      status: r.status,
      suggestedBy: r.suggested_by ?? undefined,
      createdAt: r.created_at,
    }));
  }

  async suggestEquipment(parkId: string, equipment: EquipmentType): Promise<void> {
    const { error } = await client().rpc('suggest_park_equipment', {
      target_park_id: parkId,
      equipment,
    });
    if (error) throw new Error(error.message);
  }

  async reviewEquipmentSuggestion(suggestionId: string, approve: boolean): Promise<void> {
    const { error } = await client().rpc('admin_review_equipment_suggestion', {
      suggestion_id: suggestionId,
      approve,
    });
    if (error) throw new Error(error.message);
  }

  async adminAddEquipment(parkId: string, equipment: EquipmentType): Promise<void> {
    const { error } = await client().rpc('admin_add_park_equipment', {
      target_park_id: parkId,
      equipment,
    });
    if (error) throw new Error(error.message);
  }
}

export const parkRepository: ParkRepository = new SupabaseParkRepository();
