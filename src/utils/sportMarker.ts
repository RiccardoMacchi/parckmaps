import { canonicalSport, sportColor } from '@/utils/sports';
import { SPORT_GLYPH_INNER } from '@/utils/sportGlyphs';
import type { CanonicalSport, SportType } from '@/types/parks';

// =====================================================================
// Icone SVG degli sport come stringhe statiche, per i marker della mappa
// (nodi DOM del MapProvider, fuori da React). Le forme sono le stesse
// icone lucide usate nella barra dei filtri (v0.417.0), così l'utente
// associa a colpo d'occhio marker ⇄ chip. Un solo punto di verità visivo.
// =====================================================================

const svg = (inner: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

// Contenuto interno di ciascuna icona (path/circle presi da lucide-react).
const SPORT_ICON_INNER: Record<CanonicalSport, string> = {
  calisthenics: [
    '<path d="M14.4 14.4 9.6 9.6"/>',
    '<path d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"/>',
    '<path d="m21.5 21.5-1.4-1.4"/>',
    '<path d="M3.9 3.9 2.5 2.5"/>',
    '<path d="M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"/>',
  ].join(''),
  gym: [
    '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/>',
    '<path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/>',
    '<path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>',
    '<path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  ].join(''),
  running: [
    '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/>',
    '<path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/>',
    '<path d="M16 17h4"/><path d="M4 13h4"/>',
  ].join(''),
  cycling: [
    '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/>',
    '<circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  ].join(''),
  swimming: [
    '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    '<path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    '<path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  ].join(''),
  football: [
    '<path d="M12 13V2l8 4-8 4"/>',
    '<path d="M20.561 10.222a9 9 0 1 1-12.55-5.29"/>',
    '<path d="M8.002 9.997a5 5 0 1 0 8.9 2.02"/>',
  ].join(''),
  basketball: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>',
  tennis: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  climbing: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  yoga: [
    '<circle cx="12" cy="5" r="1"/><path d="m9 20 3-6 3 6"/>',
    '<path d="m6 8 6 2 6-2"/><path d="M12 10v4"/>',
  ].join(''),
  hiking: [
    '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/>',
    '<path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>',
  ].join(''),
  other: [
    '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>',
    '<path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>',
    '<path d="M4 22h16"/>',
    '<path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>',
    '<path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>',
    '<path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  ].join(''),
};

// SVG completo per sport canonico, calcolato una sola volta.
const SPORT_MARKER_SVG: Record<CanonicalSport, string> = Object.fromEntries(
  (Object.keys(SPORT_ICON_INNER) as CanonicalSport[]).map((s) => [s, svg(SPORT_ICON_INNER[s])])
) as Record<CanonicalSport, string>;

// Cache dei marker con icona dedicata per slug (calcolati una sola volta).
const glyphMarkerSvg: Record<string, string> = {};

// Marker per uno slug qualsiasi: prima l'icona dedicata allo slug (sci, golf,
// rugby…), poi quella canonica (calcio, tennis…) e infine la coppa generica —
// sempre un pin valido.
export const sportMarkerIcon = (sport: SportType): string => {
  const glyph = SPORT_GLYPH_INNER[sport];
  if (glyph) return (glyphMarkerSvg[sport] ??= svg(glyph));
  const canon = canonicalSport(sport);
  return SPORT_MARKER_SVG[canon ?? 'other'];
};

// Colore del marker: dedicato per gli sport noti, deterministico per gli altri.
export const sportMarkerColor = (sport: SportType): string => sportColor(sport);
