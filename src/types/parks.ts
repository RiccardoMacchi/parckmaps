// =====================================================================
// ParkMaps — Tipi di dominio dei parchi di calisthenics.
// Gli enum sono centralizzati qui: mai stringhe duplicate nel codice.
// =====================================================================

export type ParkSource = 'user' | 'openstreetmap' | 'google';

// Tipo di sport praticabile in un luogo: dimensione principale con cui la
// mappa viene filtrata. Un luogo può offrirne più di uno.
export type SportType =
  | 'calisthenics'
  | 'gym'
  | 'running'
  | 'cycling'
  | 'swimming'
  | 'football'
  | 'basketball'
  | 'tennis'
  | 'climbing'
  | 'yoga'
  | 'hiking'
  | 'other';

export type ParkVerificationStatus = 'pending' | 'verified' | 'rejected' | 'archived';

export type ParkVisibility = 'public' | 'community' | 'private';

export type ParkAccessType = 'free' | 'restricted' | 'paid' | 'unknown';

export type ParkSurfaceType =
  | 'rubber'
  | 'grass'
  | 'sand'
  | 'concrete'
  | 'gravel'
  | 'wood'
  | 'other'
  | 'unknown';

export type EquipmentType =
  | 'pull_up_bar'
  | 'parallel_bars'
  | 'low_bar'
  | 'monkey_bars'
  | 'rings'
  | 'wall_bars'
  | 'dip_station'
  | 'ab_bench'
  | 'push_up_bars'
  | 'human_flag_pole'
  | 'squat_station'
  | 'other';

export type ParkReportReason =
  | 'not_existing'
  | 'wrong_info'
  | 'duplicate'
  | 'inappropriate'
  | 'other';

export type ParkReportStatus = 'open' | 'resolved' | 'dismissed';

export type PhotoModerationStatus = 'pending' | 'approved' | 'rejected';

export const SPORT_TYPES: SportType[] = [
  'calisthenics',
  'gym',
  'running',
  'cycling',
  'swimming',
  'football',
  'basketball',
  'tennis',
  'climbing',
  'yoga',
  'hiking',
  'other',
];

export const EQUIPMENT_TYPES: EquipmentType[] = [
  'pull_up_bar',
  'parallel_bars',
  'low_bar',
  'monkey_bars',
  'rings',
  'wall_bars',
  'dip_station',
  'ab_bench',
  'push_up_bars',
  'human_flag_pole',
  'squat_station',
  'other',
];

export const SURFACE_TYPES: ParkSurfaceType[] = [
  'rubber',
  'grass',
  'sand',
  'concrete',
  'gravel',
  'wood',
  'other',
  'unknown',
];

export const ACCESS_TYPES: ParkAccessType[] = ['free', 'restricted', 'paid', 'unknown'];

export const PARK_VISIBILITIES: ParkVisibility[] = ['public', 'community', 'private'];

export const PARK_REPORT_REASONS: ParkReportReason[] = [
  'not_existing',
  'wrong_info',
  'duplicate',
  'inappropriate',
  'other',
];

// ------------------------------ Entità -------------------------------

export interface ParkEquipment {
  id: string;
  parkId: string;
  equipmentType: EquipmentType;
  quantity?: number;
}

export type EquipmentSuggestionStatus = 'pending' | 'approved' | 'rejected';

// Proposta di attrezzo fatta da un utente, in attesa di un moderatore.
export interface ParkEquipmentSuggestion {
  id: string;
  parkId: string;
  equipmentType: EquipmentType;
  status: EquipmentSuggestionStatus;
  suggestedBy?: string;
  createdAt: string;
}

export interface ParkPhoto {
  id: string;
  parkId: string;
  storagePath: string;
  thumbnailPath?: string;
  uploadedBy?: string;
  moderationStatus: PhotoModerationStatus;
  createdAt: string;
  // URL firmati risolti a runtime (il bucket è privato).
  url?: string;
  thumbnailUrl?: string;
}

export interface Park {
  id: string;
  name: string;
  slug?: string;
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  region?: string;
  countryCode?: string;
  description?: string;
  source: ParkSource;
  externalSourceType?: string;
  externalSourceId?: string;
  externalTags?: Record<string, string>;
  verificationStatus: ParkVerificationStatus;
  visibility: ParkVisibility;
  accessType: ParkAccessType;
  surfaceType: ParkSurfaceType;
  lighting?: boolean;
  openingHours?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  lastVerifiedAt?: string;
  lastSyncedAt?: string;
  // Sport praticabili nel luogo (colonna denormalizzata sulla riga parks).
  sportTypes: SportType[];
  // Campi denormalizzati restituiti dalle query di ricerca.
  equipmentTypes: EquipmentType[];
  distanceM?: number;
}

export interface ParkFavorite {
  userId: string;
  parkId: string;
  createdAt: string;
}

export interface ParkReport {
  id: string;
  parkId: string;
  userId?: string;
  reason: ParkReportReason;
  details?: string;
  status: ParkReportStatus;
  createdAt: string;
}

// ---------------------------- Query/filtri ---------------------------

export interface BBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

export interface ParkFilters {
  // Sport selezionati: vuoto = tutti gli sport.
  sports: SportType[];
  equipment: EquipmentType[];
  accessType?: ParkAccessType;
  lighting?: boolean;
  onlyFavorites?: boolean;
}

export const EMPTY_PARK_FILTERS: ParkFilters = { sports: [], equipment: [] };

// Input per la creazione/modifica di un parco da parte dell'utente.
export interface ParkDraft {
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  description?: string;
  visibility: ParkVisibility;
  accessType: ParkAccessType;
  surfaceType: ParkSurfaceType;
  lighting?: boolean;
  openingHours?: string;
  sportTypes: SportType[];
  equipment: EquipmentType[];
}
