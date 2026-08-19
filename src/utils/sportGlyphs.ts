// =====================================================================
// Icone dedicate per singolo sport (slug del DB) — UNICA fonte di verità.
//
// Ogni voce è il "contenuto interno" di un'icona SVG 24×24 in stile linea
// (coerente con lucide: stroke, niente fill). Viene riusato in due posti:
//   • marker della mappa (sportMarker.ts) → stringa SVG nel DOM;
//   • chip dei filtri (sports.ts → sportIcon) → componente React.
// Gli slug non presenti qui ricadono sull'icona canonica (calcio, tennis…)
// o, in ultima istanza, sulla coppa generica. Così ogni sport del DB ha una
// sua icona riconoscibile invece del solito trofeo.
// =====================================================================

export const SPORT_GLYPH_INNER: Record<string, string> = {
  // --- arti da combattimento -----------------------------------------
  // Spade incrociate (lucide Swords).
  arti_marziali:
    '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
  // Fioretto singolo (lucide Sword).
  scherma:
    '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/>',
  // Cintura annodata con lembi.
  judo:
    '<path d="M3 11h18"/><path d="M3 14.5h18"/><path d="M9.5 14.5v4l-2 2"/><path d="M14.5 14.5v4l2 2"/>',
  // Pugno che colpisce un bersaglio.
  karate:
    '<circle cx="18" cy="12" r="3"/><path d="M3 12h9"/><path d="m9 8.5 3.5 3.5L9 15.5"/>',
  // Gamba alta in calcio.
  taekwondo:
    '<circle cx="7.5" cy="6.5" r="2"/><path d="M7.5 8.5v5"/><path d="m7.5 13.5-3 5"/><path d="m7.5 10.5 9-3"/>',
  // Presa: due linee che si intrecciano.
  lotta:
    '<path d="M3 9c4 0 5 2.5 9 2.5s5-2.5 9-2.5"/><path d="M3 15c4 0 5-2.5 9-2.5s5 2.5 9 2.5"/>',

  // --- palla / racchetta ---------------------------------------------
  // Volano (lucide Feather).
  badminton:
    '<path d="M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z"/><path d="M16 8 2 22"/><path d="M17.5 15H9"/>',
  // Palla con cuciture.
  baseball:
    '<circle cx="12" cy="12" r="9"/><path d="M6.6 5.6c2.4 2 3.4 4.3 3.4 6.4s-1 4.4-3.4 6.4"/><path d="M17.4 5.6c-2.4 2-3.4 4.3-3.4 6.4s1 4.4 3.4 6.4"/>',
  // Mazza e pallina.
  softball:
    '<circle cx="6.5" cy="17.5" r="2.6"/><path d="M9 15 18.5 5.5"/><path d="m16.5 4 3.5 3.5"/>',
  // Boccia grande + pallino.
  bocce: '<circle cx="9" cy="14" r="4.5"/><circle cx="17.5" cy="9.5" r="2.5"/>',
  // Palla numerata + stecca.
  biliardo:
    '<circle cx="9" cy="15" r="4.5"/><circle cx="9" cy="15" r="1.6"/><path d="M12.2 11.8 21 3"/>',
  // Birillo + palla.
  bowling:
    '<path d="M9 3.5c-1.8 0-2.4 3.5-1.6 7.5.6 3 .4 9.5 1.6 9.5s1-6.5 1.6-9.5c.8-4 .2-7.5-1.6-7.5Z"/><circle cx="17" cy="16.5" r="4"/><circle cx="15.7" cy="15.2" r="0.55" fill="currentColor"/><circle cx="17.7" cy="14.9" r="0.55" fill="currentColor"/>',
  // Racchetta ovale + pallina.
  squash:
    '<ellipse cx="9" cy="8.5" rx="5" ry="6"/><path d="M12.5 12.8 18 18.5"/><circle cx="18" cy="7.5" r="1.4"/>',
  // Racchetta rotonda da ping pong + pallina.
  tennis_tavolo:
    '<circle cx="10" cy="10" r="6"/><path d="M14.2 14.2 18.5 18.5"/><circle cx="18" cy="8" r="1.4"/>',
  // Pallone ovale con lacci.
  rugby:
    '<ellipse cx="12" cy="12" rx="9.5" ry="6" transform="rotate(-35 12 12)"/><path d="M9.5 12h5"/><path d="M11 10.5v3"/><path d="M13 10.5v3"/>',
  // Bandierina nella buca + pallina.
  golf:
    '<path d="M11 4v11"/><path d="M11 4l6 2.2L11 8.5"/><ellipse cx="11" cy="17.5" rx="6.5" ry="2.2"/><circle cx="8" cy="19" r="0.8" fill="currentColor"/>',

  // --- acqua ----------------------------------------------------------
  // Barca a vela (lucide Sailboat).
  vela:
    '<path d="M22 18H2a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4Z"/><path d="M21 14 10 2 3 14h18Z"/><path d="M10 2v16"/>',
  // Vela con boma su tavola.
  windsurf:
    '<path d="M12 3 6.5 15H12z"/><path d="M12 3v15"/><path d="M4 18h16"/><path d="M12 15l3.5-1"/>',
  // Vento (lucide Wind).
  kitesurf:
    '<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/>',
  // Tavola da surf con stringer.
  surf: '<path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14Z"/><path d="M8.5 15.5 15.5 8.5"/>',
  // Maschera + boccaglio.
  sub: '<rect x="3.5" y="8.5" width="10" height="6" rx="3"/><path d="M13.5 10.5c3 0 3.5 2 3.5 4.5"/>',
  // Pagaia a due pale.
  canoa_kayak:
    '<path d="M3 21 21 3"/><path d="M3 21c-1.4-1.4-1.4-3 0-4.4"/><path d="M21 3c1.4 1.4 1.4 3 0 4.4"/>',
  // Remo con pala + acqua.
  canottaggio:
    '<circle cx="16.5" cy="8" r="3"/><path d="M14.5 10 4 20.5"/><path d="M3 22c2-1.2 4-1.2 6 0"/>',

  // --- inverno / montagna --------------------------------------------
  // Sci paralleli con punte.
  sci: '<path d="M4 18 15 7"/><path d="M8 20 19 9"/><path d="M15 7c1.2-1.2 2.2-1.4 3 .2"/><path d="M19 9c1.2-1.2 2.2-1.4 3 .2"/>',
  // Bastone + disco su ghiaccio.
  hockey_ghiaccio:
    '<path d="M7 3v11.5a2.5 2.5 0 0 0 2.5 2.5H18"/><ellipse cx="8" cy="20.5" rx="3" ry="1.3"/>',
  // Bastone + pallina su prato.
  hockey_prato:
    '<path d="M7 3v11.5a2.5 2.5 0 0 0 2.5 2.5H18"/><circle cx="8" cy="20" r="1.7"/>',

  // --- ruote / movimento ---------------------------------------------
  // Tavola concava + ruote.
  skate:
    '<path d="M3 13.5c0 1.6 1.2 1.6 2.2 1.6h13.6c1 0 2.2 0 2.2-1.6"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/>',
  skateboard:
    '<path d="M3 13.5c0 1.6 1.2 1.6 2.2 1.6h13.6c1 0 2.2 0 2.2-1.6"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/>',
  // Figura che salta oltre un ostacolo.
  parkour:
    '<circle cx="8" cy="5" r="1.9"/><path d="M8 7v4l-3 4"/><path d="M8 9l7-2"/><path d="M11 10.5 15 15"/><path d="M4 20h16"/>',
  // Figura a gambe divaricate.
  ginnastica:
    '<circle cx="12" cy="4.5" r="1.8"/><path d="M12 6.3v6.2"/><path d="m12 12.5-4.5 6"/><path d="m12 12.5 4.5 6"/><path d="M7 9.5h10"/>',

  // --- altri ----------------------------------------------------------
  // Guantone da boxe.
  boxe:
    '<rect x="5" y="8" width="11" height="10" rx="4"/><path d="M16 10a2.5 2.5 0 0 1 0 5"/><path d="M9 8V7a2.5 2.5 0 0 1 5 0v1"/>',
  // Note musicali (lucide Music).
  danza:
    '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  // Ferro di cavallo.
  equitazione:
    '<path d="M6 21v-8a6 6 0 0 1 12 0v8"/><path d="M4.5 21H8"/><path d="M16 21h3.5"/>',
  // Arco con freccia.
  tiro_arco:
    '<path d="M6 3a12 12 0 0 1 0 18"/><path d="M6 3v18"/><path d="M4 12h16"/><path d="m15 8 5 4-5 4"/>',
  // Mirino (lucide Crosshair).
  tiro_segno:
    '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
};
