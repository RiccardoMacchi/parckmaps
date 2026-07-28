import React, { useState } from 'react';
import { MapPin } from 'lucide-react';
import { cn } from '@/utils/cn';

// =====================================================================
// Logo di SportLands: immagine public/logo.png. Se il file non è ancora
// presente, ripiega su un segnaposto a gradiente così l'app non mostra
// mai un'immagine rotta.
// =====================================================================
export const Logo: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className,
}) => {
  const [broken, setBroken] = useState(false);
  const box = { width: size, height: size } as const;

  if (broken) {
    return (
      <div
        className={cn(
          'grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-accent text-white',
          className
        )}
        style={box}
      >
        <MapPin size={Math.round(size * 0.5)} />
      </div>
    );
  }

  return (
    <img
      src="/logo.png"
      alt="SportLands"
      width={size}
      height={size}
      style={box}
      onError={() => setBroken(true)}
      className={cn('shrink-0 object-contain', className)}
    />
  );
};

// Marchio testuale: "Sport" + "Lands" evidenziato nel colore brand.
export const Wordmark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={cn('font-display font-bold tracking-tight', className)}>
    Sport<span className="text-brand">Lands</span>
  </span>
);
