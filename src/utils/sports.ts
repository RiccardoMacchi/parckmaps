import React from 'react';
import { Trophy } from 'lucide-react';
import type { CanonicalSport, SportType } from '@/types/parks';
import { SPORT_COLOR, SPORT_ICON } from '@/utils/parkConstants';
import { SPORT_GLYPH_INNER } from '@/utils/sportGlyphs';

// =====================================================================
// Vocabolario sport dell'app — SINGOLA fonte di verità.
//
// Gli sport non sono un enum chiuso: sono slug LIBERI ricavati dalla
// colonna `sports` del DB (testo, es. "calcio", "arti_marziali;karate",
// "tennis_tavolo"). Questo modulo li normalizza in slug e ne deriva
// etichetta, colore, icona e nome dell'immagine placeholder. Gli slug
// "noti" ereditano lo stile dedicato (colore/icona), gli altri usano uno
// stile generico ma coerente. Così l'app segue i dati senza modifiche.
// =====================================================================

/** Normalizza un termine grezzo in slug: minuscolo, senza accenti, _ come separatore. */
export function toSportSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // via gli accenti (segni combinanti)
    .replace(/[^a-z0-9]+/g, '_') // ogni non alfanumerico → _
    .replace(/^_+|_+$/g, ''); // niente _ ai bordi
}

// Interpreta la colonna `sports` (testo) in slug distinti. I valori possono
// essere separati da virgola, punto e virgola o slash (formati OSM/CSV/DB).
// Nessuno sport valido → [] (il luogo resta comunque sulla mappa).
export function parseSports(raw?: string | null): SportType[] {
  if (!raw) return [];
  const slugs = raw
    .split(/[;,/|]/)
    .map(toSportSlug)
    .filter(Boolean);
  return Array.from(new Set(slugs));
}

// Serializza gli slug scelti verso la colonna `sports` (testo, virgole).
export function serializeSports(sports: SportType[]): string {
  return Array.from(new Set(sports.map(toSportSlug).filter(Boolean))).join(',');
}

// Ricava lo sport principale di un luogo (il primo dichiarato).
export function primarySport(sports: SportType[]): SportType {
  return sports[0] ?? 'other';
}

// -------------------- Slug noti → sport canonico ---------------------
// Solo per lo STILE (colore/icona/marker): abbina i termini italiani e
// inglesi più comuni a uno degli sport canonici. Tutto il resto resta uno
// slug libero con stile generico.
const CANONICAL_BY_SLUG: Record<string, CanonicalSport> = {
  // calcio
  calcio: 'football',
  calcetto: 'football',
  futsal: 'football',
  football: 'football',
  soccer: 'football',
  // basket
  basket: 'basketball',
  pallacanestro: 'basketball',
  basketball: 'basketball',
  // tennis / racchette
  tennis: 'tennis',
  padel: 'tennis',
  paddle: 'tennis',
  tennis_tavolo: 'tennis',
  ping_pong: 'tennis',
  // nuoto
  nuoto: 'swimming',
  piscina: 'swimming',
  swimming: 'swimming',
  // corsa / atletica
  corsa: 'running',
  atletica: 'running',
  running: 'running',
  jogging: 'running',
  // ciclismo
  ciclismo: 'cycling',
  bici: 'cycling',
  bicicletta: 'cycling',
  mtb: 'cycling',
  cycling: 'cycling',
  // palestra / fitness
  palestra: 'gym',
  fitness: 'gym',
  gym: 'gym',
  // calisthenics
  calisthenics: 'calisthenics',
  street_workout: 'calisthenics',
  // arrampicata
  arrampicata: 'climbing',
  boulder: 'climbing',
  climbing: 'climbing',
  // yoga
  yoga: 'yoga',
  pilates: 'yoga',
  // escursionismo
  escursionismo: 'hiking',
  trekking: 'hiking',
  hiking: 'hiking',
};

export function canonicalSport(slug: SportType): CanonicalSport | undefined {
  return CANONICAL_BY_SLUG[slug];
}

// Etichetta leggibile: per gli slug italiani è già di per sé corretta
// (es. "arti_marziali" → "Arti marziali", "tennis_tavolo" → "Tennis tavolo").
export function sportLabel(slug: SportType): string {
  if (!slug) return '';
  const words = slug.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Palette per gli sport senza colore dedicato: tonalità scure e distinte,
// coerenti con quelle canoniche (icona/bordo bianchi restano leggibili).
const GENERIC_PALETTE = [
  '#2563eb', '#7c3aed', '#db2777', '#0d9488', '#0891b2',
  '#16a34a', '#ea580c', '#ca8a04', '#b45309', '#c026d3',
  '#4d7c0f', '#0369a1', '#9333ea', '#dc2626', '#059669',
];

function hashSlug(slug: string): number {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function sportColor(slug: SportType): string {
  const canon = canonicalSport(slug);
  if (canon) return SPORT_COLOR[canon];
  return GENERIC_PALETTE[hashSlug(slug) % GENERIC_PALETTE.length];
}

// Le icone degli sport sono usate come <Icon size={n} style={…} />, sia le
// lucide sia i glifi dedicati: un tipo comune compatibile con entrambe.
export type SportIconComponent = React.ComponentType<{
  size?: number | string;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
  strokeWidth?: number | string;
}>;

// Costruisce (una sola volta per slug) un componente icona dallo stile lucide
// a partire dal contenuto interno SVG del glifo dedicato allo sport.
const glyphCache = new Map<string, SportIconComponent>();
function glyphIcon(slug: string, inner: string): SportIconComponent {
  const cached = glyphCache.get(slug);
  if (cached) return cached;
  const Icon: SportIconComponent = ({
    size = 24,
    color = 'currentColor',
    strokeWidth = 2,
    className,
    style,
  }) =>
    React.createElement('svg', {
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: color,
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      className,
      style,
      dangerouslySetInnerHTML: { __html: inner },
    });
  Icon.displayName = `SportGlyph(${slug})`;
  glyphCache.set(slug, Icon);
  return Icon;
}

// Icona dello sport: prima il glifo dedicato allo slug (sci, golf, rugby…),
// poi l'icona lucide canonica (calcio, tennis…) e infine la coppa generica.
export function sportIcon(slug: SportType): SportIconComponent {
  const inner = SPORT_GLYPH_INNER[slug];
  if (inner) return glyphIcon(slug, inner);
  const canon = canonicalSport(slug);
  return canon ? SPORT_ICON[canon] : Trophy;
}

// Nome del file immagine placeholder per lo sport: identità con lo slug
// (calcio → calcio.jpg). Se il file non esiste, PlaceholderImage ripiega
// automaticamente su placeholder.jpg.
export function sportImageName(slug: SportType): string {
  return slug;
}

// Suggerimenti in fase di inserimento/modifica luogo: sport comuni in
// italiano (quelli con immagine dedicata in testa). Non è un catalogo
// chiuso — l'utente può comunque avere altri slug provenienti dai dati.
export const KNOWN_SPORTS: SportType[] = [
  'calcio',
  'calisthenics',
  'palestra',
  'corsa',
  'nuoto',
  'ciclismo',
  'tennis',
  'tennis_tavolo',
  'basket',
  'pallavolo',
  'arrampicata',
  'atletica',
  'yoga',
  'escursionismo',
  'padel',
  'bowling',
  'golf',
  'sci',
  'rugby',
  'baseball',
  'bocce',
  'biliardo',
  'equitazione',
  'danza',
  'arti_marziali',
  'skateboard',
  'other',
];
