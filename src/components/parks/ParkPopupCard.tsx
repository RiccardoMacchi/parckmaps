import React, { useRef, useState } from 'react';
import { Heart, Navigation, ImagePlus, Flag, X, MapPin, Loader2 } from 'lucide-react';
import { PlaceholderImage } from './PlaceholderImage';
import { SportChips, VerificationBadge } from './ParkBadges';
import { ReportParkDialog } from './ReportParkDialog';
import { useTranslation } from '@/hooks/useTranslation';
import { useUIStore } from '@/store/uiStore';
import { useToastStore } from '@/store/toastStore';
import { useParkPhotos, useUploadParkPhoto } from '@/hooks/useParks';
import { formatDistance } from '@/utils/geo';
import { openDirections } from '@/utils/directions';
import { cn } from '@/utils/cn';
import type { Park } from '@/types/parks';

// =====================================================================
// Card compatta ancorata sopra il pin (stile Google Maps): immagine,
// info principali e azioni rapide (naviga, preferiti, aggiungi foto,
// segnala). Sostituisce la pagina di dettaglio, rimossa.
// =====================================================================
export const ParkPopupCard: React.FC<{
  park: Park;
  favorite: boolean;
  onToggleFavorite: (id: string, favorite: boolean) => void;
  onClose: () => void;
  requireAuth: () => boolean;
}> = ({ park, favorite, onToggleFavorite, onClose, requireAuth }) => {
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const toast = useToastStore((s) => s.push);
  const place = [park.address, park.city].filter(Boolean).join(', ');

  const { data: photos = [] } = useParkPhotos(park.id);
  const uploadPhoto = useUploadParkPhoto();
  const fileRef = useRef<HTMLInputElement>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const firstPhoto = photos.find((p) => p.moderationStatus === 'approved') ?? photos[0];

  const onPickPhoto = () => {
    if (!requireAuth()) return;
    fileRef.current?.click();
  };

  const onFile = (file?: File) => {
    if (!file) return;
    uploadPhoto.mutate(
      { parkId: park.id, file },
      {
        onSuccess: () => toast(t('parks.photoUploaded'), 'success'),
        onError: (err) =>
          toast(err instanceof Error ? err.message : t('parks.loadError'), 'error'),
      }
    );
  };

  return (
    <div className="w-[248px] text-left">
      <div className="relative">
        {firstPhoto?.thumbnailUrl || firstPhoto?.url ? (
          <img
            src={firstPhoto.thumbnailUrl ?? firstPhoto.url}
            alt={park.name}
            className="h-24 w-full object-cover"
          />
        ) : (
          // Nessuna foto: immagine illustrativa in base allo sport principale
          // del luogo (es. sci.jpg per una pista da sci), con fallback generico
          // gestito da PlaceholderImage se lo sport non ha un'immagine dedicata.
          <PlaceholderImage
            sportTypes={park.sportTypes}
            alt={park.name}
            className="h-24 w-full object-cover"
          />
        )}
        <button
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/60"
        >
          <X size={14} />
        </button>
      </div>

      <div className="space-y-2 p-3">
        <div>
          <p className="truncate font-display font-semibold leading-tight">{park.name}</p>
          {place && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
              <MapPin size={12} className="shrink-0" />
              <span className="truncate">{place}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Tutti gli sport praticabili, scritti per esteso. */}
          <SportChips sports={park.sportTypes} />
          <VerificationBadge status={park.verificationStatus} />
          {park.distanceM !== undefined && (
            <span className="text-xs font-semibold text-brand">
              {formatDistance(park.distanceM, language)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            onClick={() => openDirections(park)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand px-2.5 py-2 text-xs font-medium text-white transition hover:bg-brand-700"
          >
            <Navigation size={14} />
            {t('parks.navigate')}
          </button>
          <button
            onClick={() => onToggleFavorite(park.id, !favorite)}
            aria-label={favorite ? t('parks.removeFavorite') : t('parks.addFavorite')}
            title={favorite ? t('parks.removeFavorite') : t('parks.addFavorite')}
            className={cn(
              'grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition',
              favorite
                ? 'border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-500/40 dark:bg-amber-500/10'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-700'
            )}
          >
            <Heart size={15} fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={onPickPhoto}
            aria-label={t('parks.addPhoto')}
            title={t('parks.addPhoto')}
            disabled={uploadPhoto.isPending}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50 dark:border-ink-700 dark:hover:bg-ink-700"
          >
            {uploadPhoto.isPending ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <ImagePlus size={15} />
            )}
          </button>
          <button
            onClick={() => {
              if (requireAuth()) setReportOpen(true);
            }}
            aria-label={t('parks.report')}
            title={t('parks.report')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-700"
          >
            <Flag size={15} />
          </button>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <ReportParkDialog parkId={park.id} open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
};
