import React from 'react';
import { Heart, Lock, Users } from 'lucide-react';
import { Card } from '@/components/ui/Primitives';
import { EquipmentChips, SportChips, VerificationBadge } from './ParkBadges';
import { useTranslation } from '@/hooks/useTranslation';
import { useUIStore } from '@/store/uiStore';
import { formatDistance } from '@/utils/geo';
import { parkPlaceholderImage } from '@/utils/parkConstants';
import { cn } from '@/utils/cn';
import type { Park } from '@/types/parks';

// Riga di un parco nella vista elenco.
export const ParkListItem: React.FC<{
  park: Park;
  favorite: boolean;
  onOpen: (id: string) => void;
  onToggleFavorite: (id: string, favorite: boolean) => void;
}> = ({ park, favorite, onOpen, onToggleFavorite }) => {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);

  return (
    <Card
      className="flex cursor-pointer items-start gap-3 transition hover:border-brand/40"
      onClick={() => onOpen(park.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(park.id)}
    >
      {/* Miniatura illustrativa: parco o palestra, in base alla categoria. */}
      <img
        src={parkPlaceholderImage(park)}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="h-11 w-11 shrink-0 rounded-xl object-cover"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate font-medium">{park.name}</p>
          <button
            aria-label={favorite ? t('parks.removeFavorite') : t('parks.addFavorite')}
            className={cn(
              'shrink-0 rounded-lg p-1.5 transition',
              favorite
                ? 'text-amber-500'
                : 'text-slate-300 hover:text-slate-500 dark:text-ink-600'
            )}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(park.id, !favorite);
            }}
          >
            <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
          </button>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
          {park.distanceM !== undefined && (
            <span className="font-semibold text-brand">
              {formatDistance(park.distanceM, language)}
            </span>
          )}
          {(park.address || park.city) && (
            <span className="truncate">{[park.address, park.city].filter(Boolean).join(', ')}</span>
          )}
          {park.visibility === 'private' && <Lock size={12} />}
          {park.visibility === 'community' && <Users size={12} />}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <VerificationBadge status={park.verificationStatus} />
          <SportChips sports={park.sportTypes} max={2} />
          <EquipmentChips equipment={park.equipmentTypes} max={2} />
        </div>
      </div>
    </Card>
  );
};
