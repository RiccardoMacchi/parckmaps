// =====================================================================
// SportLands — Tipi di dominio dei parchi di calisthenics.
// Gli enum sono centralizzati qui: mai stringhe duplicate nel codice.
// =====================================================================

export type ParkSource = 'user' | 'openstreetmap' | 'google';

// Sport praticabile in un luogo. È uno slug LIBERO derivato dalla colonna
// `sports` del DB (testo, es. "calcio", "arti_marziali", "tennis_tavolo"):
// il vocabolario non è chiuso, così l'app segue i dati senza modifiche.
// Vedi utils/sports.ts per parsing, etichette, colori, icone e immagini.
export type SportType = string;

// Sottoinsieme "noto" di sport per cui l'app ha stile dedicato (colore,
// icona, marker). Ogni slug libero viene ricondotto a uno di questi quando
// possibile (vedi canonicalSport), altrimenti usa uno stile generico.
export type CanonicalSport =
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

export type ParkReportReason =
  | 'not_existing'
  | 'wrong_info'
  | 'duplicate'
  | 'inappropriate'
  | 'other';

export type ParkReportStatus = 'open' | 'resolved' | 'dismissed';

export type PhotoModerationStatus = 'pending' | 'approved' | 'rejected';

// Elenco degli sport "noti" (canonici). Non è più il catalogo chiuso
// dell'app — quello è dinamico, ricavato dai dati (vedi utils/sports.ts
// KNOWN_SPORTS per i suggerimenti in fase di inserimento).
export const CANONICAL_SPORTS: CanonicalSport[] = [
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
  // Distanza dall'utente, calcolata dalle query di ricerca.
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
  accessType?: ParkAccessType;
  lighting?: boolean;
  onlyFavorites?: boolean;
}

export const EMPTY_PARK_FILTERS: ParkFilters = { sports: [] };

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
}
