import React, { useEffect, useState } from 'react';
import outdoorFallback from '@/placeholders/outdoor.jpg';
import type { SportType } from '@/types/parks';

// =====================================================================
// Immagine illustrativa di un luogo, scelta in base allo sport principale:
// public/placeholders/<sport>.png (es. calisthenics.png, swimming.png…).
// Se il file per quello sport non esiste ancora, ripiega su un'immagine
// generica inclusa nel bundle, senza mostrare l'icona di immagine rotta.
// =====================================================================

export const sportPlaceholderUrl = (sport: SportType): string =>
  `/placeholders/${sport}.png`;

export const PlaceholderImage: React.FC<{
  sportTypes: SportType[];
  alt?: string;
  className?: string;
}> = ({ sportTypes, alt = '', className }) => {
  const sport = sportTypes[0] ?? 'other';
  const [src, setSrc] = useState(sportPlaceholderUrl(sport));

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
        if (src !== outdoorFallback) setSrc(outdoorFallback);
      }}
    />
  );
};
