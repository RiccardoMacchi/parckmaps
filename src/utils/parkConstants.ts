// Versioni JPEG compresse (~180 KB) delle illustrazioni: le .png
// originali (~2,6 MB) restano nella cartella ma non vengono bundlate.
import {
  Dumbbell,
  Building2,
  Footprints,
  Bike,
  Waves,
  Goal,
  CircleDot,
  Target,
  Mountain,
  PersonStanding,
  Tent,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import indoorPlaceholder from '@/placeholders/indoor.jpg';
import outdoorPlaceholder from '@/placeholders/outdoor.jpg';
import type { TranslationKey } from '@/context/i18n';
import type {
  EquipmentType,
  ParkAccessType,
  ParkReportReason,
  ParkSource,
  ParkSurfaceType,
  ParkVerificationStatus,
  ParkVisibility,
  SportType,
} from '@/types/parks';

// =====================================================================
// Mapping enum → chiavi i18n per la sezione Parchi. Unico punto in cui
// gli enum incontrano le etichette: mai stringhe duplicate nei componenti.
// =====================================================================

export const SPORT_KEY: Record<SportType, TranslationKey> = {
  calisthenics: 'sport.calisthenics',
  gym: 'sport.gym',
  running: 'sport.running',
  cycling: 'sport.cycling',
  swimming: 'sport.swimming',
  football: 'sport.football',
  basketball: 'sport.basketball',
  tennis: 'sport.tennis',
  climbing: 'sport.climbing',
  yoga: 'sport.yoga',
  hiking: 'sport.hiking',
  other: 'sport.other',
};

// Colore identificativo di ciascuno sport: tinge i marker sulla mappa e i
// pallini di legenda nella barra dei filtri. Scelti scuri e distinti così
// l'icona bianca e il bordo bianco restano leggibili sul pin.
export const SPORT_COLOR: Record<SportType, string> = {
  calisthenics: '#2563eb',
  gym: '#7c3aed',
  running: '#db2777',
  cycling: '#0d9488',
  swimming: '#0891b2',
  football: '#16a34a',
  basketball: '#ea580c',
  tennis: '#ca8a04',
  climbing: '#b45309',
  yoga: '#c026d3',
  hiking: '#4d7c0f',
  other: '#64748b',
};

// Icona rappresentativa di ciascuno sport, per la barra dei filtri.
export const SPORT_ICON: Record<SportType, LucideIcon> = {
  calisthenics: Dumbbell,
  gym: Building2,
  running: Footprints,
  cycling: Bike,
  swimming: Waves,
  football: Goal,
  basketball: CircleDot,
  tennis: Target,
  climbing: Mountain,
  yoga: PersonStanding,
  hiking: Tent,
  other: Trophy,
};

export const EQUIPMENT_KEY: Record<EquipmentType, TranslationKey> = {
  pull_up_bar: 'equip.pull_up_bar',
  parallel_bars: 'equip.parallel_bars',
  low_bar: 'equip.low_bar',
  monkey_bars: 'equip.monkey_bars',
  rings: 'equip.rings',
  wall_bars: 'equip.wall_bars',
  dip_station: 'equip.dip_station',
  ab_bench: 'equip.ab_bench',
  push_up_bars: 'equip.push_up_bars',
  human_flag_pole: 'equip.human_flag_pole',
  squat_station: 'equip.squat_station',
  other: 'equip.other',
};

export const SURFACE_KEY: Record<ParkSurfaceType, TranslationKey> = {
  rubber: 'surface.rubber',
  grass: 'surface.grass',
  sand: 'surface.sand',
  concrete: 'surface.concrete',
  gravel: 'surface.gravel',
  wood: 'surface.wood',
  other: 'surface.other',
  unknown: 'surface.unknown',
};

export const ACCESS_KEY: Record<ParkAccessType, TranslationKey> = {
  free: 'access.free',
  restricted: 'access.restricted',
  paid: 'access.paid',
  unknown: 'access.unknown',
};

export const VISIBILITY_KEY: Record<ParkVisibility, TranslationKey> = {
  public: 'visibility.public',
  community: 'visibility.community',
  private: 'visibility.private',
};

export const VISIBILITY_HINT_KEY: Record<ParkVisibility, TranslationKey> = {
  public: 'visibility.publicHint',
  community: 'visibility.communityHint',
  private: 'visibility.privateHint',
};

export const VERIFICATION_KEY: Record<ParkVerificationStatus, TranslationKey> = {
  pending: 'verif.pending',
  verified: 'verif.verified',
  rejected: 'verif.rejected',
  archived: 'verif.archived',
};

export const PARK_SOURCE_KEY: Record<ParkSource, TranslationKey> = {
  user: 'parkSource.user',
  openstreetmap: 'parkSource.openstreetmap',
  google: 'parkSource.google',
};

export const REPORT_REASON_KEY: Record<ParkReportReason, TranslationKey> = {
  not_existing: 'parkReport.not_existing',
  wrong_info: 'parkReport.wrong_info',
  duplicate: 'parkReport.duplicate',
  inappropriate: 'parkReport.inappropriate',
  other: 'parkReport.other',
};

// Colori badge per stato di verifica (coerenti con la palette dell'app).
export const VERIFICATION_COLOR: Record<ParkVerificationStatus, string> = {
  pending: '#F59E0B',
  verified: '#22C55E',
  rejected: '#EF4444',
  archived: '#64748B',
};

// Immagine illustrativa per i parchi senza foto: indoor (palestra) o
// outdoor (parco calistenico), in base alla categoria del luogo importato.
export const parkPlaceholderImage = (park: {
  externalTags?: Record<string, string>;
}): string =>
  /fitness_center|gym/i.test(park.externalTags?.category ?? '')
    ? indoorPlaceholder
    : outdoorPlaceholder;

// Centro mappa di default (configurabile via env), fallback: Milano.
export const DEFAULT_MAP_CENTER = {
  lat: Number(import.meta.env.VITE_PARKS_DEFAULT_LAT ?? 45.4642),
  lng: Number(import.meta.env.VITE_PARKS_DEFAULT_LNG ?? 9.19),
  zoom: 13,
};
