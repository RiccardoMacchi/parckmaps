import React, { useEffect, useState } from 'react';
import { primarySport, sportImageName } from '@/utils/sports';
import type { SportType } from '@/types/parks';

// =====================================================================
// Immagine illustrativa di un luogo, scelta in base allo sport principale.
// I file vivono in src/placeholders/ con nome = slug dello sport (italiano:
// calcio.jpg, arrampicata.jpg…) e vengono importati da Vite con hash nel
// nome (caching e cache-busting automatici). Se lo sport non ha un'immagine
// dedicata si ripiega su placeholder.jpg, senza mai mostrare immagini rotte.
// =====================================================================

// Mappa "nome file (senza estensione)" → URL con hash, generata a build time.
const imageModules = import.meta.glob<string>('../../placeholders/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const imagesByName: Record<string, string> = {};
for (const [path, url] of Object.entries(imageModules)) {
  const name = path.split('/').pop()?.replace(/\.(jpe?g|png|webp)$/i, '');
  if (name) imagesByName[name] = url;
}

// Fallback generico quando lo sport non ha (ancora) un'immagine dedicata.
const FALLBACK_URL = imagesByName['placeholder'] ?? '';

// Immagine generica multi-sport (placeholder.jpg): usata dove non ha senso
// un'immagine legata a un singolo sport (es. la card di un luogo multi-sport).
export const genericPlaceholderUrl = FALLBACK_URL;

export const sportPlaceholderUrl = (sport: SportType): string =>
  imagesByName[sportImageName(sport)] || FALLBACK_URL;

export const PlaceholderImage: React.FC<{
  sportTypes: SportType[];
  alt?: string;
  className?: string;
}> = ({ sportTypes, alt = '', className }) => {
  const sport = primarySport(sportTypes);
  const [src, setSrc] = useState(() => sportPlaceholderUrl(sport));

  // Cambio luogo/sport nello stesso componente: si riparte dall'immagine
  // dello sport (annullando un eventuale fallback precedente).
  useEffect(() => {
    setSrc(sportPlaceholderUrl(sport));
  }, [sport]);

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => {
        // Rete di sicurezza: se l'immagine dello sport non caricasse,
        // si mostra comunque il placeholder generico.
        if (FALLBACK_URL && src !== FALLBACK_URL) setSrc(FALLBACK_URL);
      }}
    />
  );
};
