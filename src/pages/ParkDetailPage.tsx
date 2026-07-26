import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { it as itLocale, enUS } from 'date-fns/locale';
import {
  ArrowLeft,
  Clock,
  Flag,
  Heart,
  ImagePlus,
  Lightbulb,
  Loader2,
  MapPin,
  Navigation,
  PencilLine,
  Ticket,
} from 'lucide-react';
import { PageHeader, PageTransition } from '@/components/ui/PageHeader';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { ParkMap } from '@/components/parks/ParkMap';
import { ParkEquipmentSection } from '@/components/parks/ParkEquipmentSection';
import { SportChips, VerificationBadge } from '@/components/parks/ParkBadges';
import { ReportParkDialog } from '@/components/parks/ReportParkDialog';
import { AddParkWizard } from '@/components/parks/AddParkWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import { useToastStore } from '@/store/toastStore';
import {
  useFavoriteParkIds,
  usePark,
  useParkPhotos,
  useToggleFavorite,
  useUploadParkPhoto,
} from '@/hooks/useParks';
import {
  ACCESS_KEY,
  PARK_SOURCE_KEY,
  parkPlaceholderImage,
  SURFACE_KEY,
  VISIBILITY_KEY,
} from '@/utils/parkConstants';
import { formatDistance, haversineM } from '@/utils/geo';
import { primarySport, sportMarkerColor, sportMarkerIcon } from '@/utils/sportMarker';
import { cn } from '@/utils/cn';

// =====================================================================
// Scheda essenziale del parco: dati, attrezzi, foto, preferiti,
// navigazione, proposta di modifica e segnalazione problemi.
// =====================================================================

export const ParkDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const language = useUIStore((s) => s.language);
  const user = useAuthStore((s) => s.user);
  const toast = useToastStore((s) => s.push);

  const { data: park, isLoading, isError } = usePark(id);
  const { data: photos = [] } = useParkPhotos(id);
  const { data: favoriteIds = [] } = useFavoriteParkIds();
  const toggleFavorite = useToggleFavorite();
  const uploadPhoto = useUploadParkPhoto();

  const [reportOpen, setReportOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [distanceM, setDistanceM] = useState<number | null>(null);

  // Distanza dall'utente SOLO se il permesso è già stato concesso:
  // la scheda non fa mai comparire il prompt di localizzazione da sola.
  useEffect(() => {
    if (!park || typeof navigator === 'undefined' || !navigator.permissions) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (status.state !== 'granted' || cancelled) return;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!cancelled) {
              setDistanceM(
                haversineM(
                  pos.coords.latitude,
                  pos.coords.longitude,
                  park.latitude,
                  park.longitude
                )
              );
            }
          },
          () => undefined,
          { maximumAge: 120_000, timeout: 8000 }
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [park]);

  if (isLoading) {
    return (
      <PageTransition>
        <div className="space-y-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-56" />
          <Skeleton className="h-40" />
        </div>
      </PageTransition>
    );
  }

  if (isError || !park) {
    return (
      <PageTransition>
        <EmptyState
          icon={<MapPin size={26} />}
          title={t('parks.notFound')}
          action={
            <Button onClick={() => navigate('/parks')}>
              <ArrowLeft size={16} />
              {t('parks.backToMap')}
            </Button>
          }
        />
      </PageTransition>
    );
  }

  const favorite = favoriteIds.includes(park.id);
  const isOwner = Boolean(user && park.createdBy === user.id);
  const dateLocale = language === 'it' ? itLocale : enUS;
  const fmtDate = (iso?: string) =>
    iso ? format(new Date(iso), 'd MMM yyyy', { locale: dateLocale }) : undefined;

  // Navigazione con l'app mappe del dispositivo (Apple/Android),
  // altrimenti indicazioni OpenStreetMap sul web.
  const openNavigation = () => {
    const { latitude, longitude } = park;
    const ua = navigator.userAgent;
    let url: string;
    if (/iphone|ipad|ipod/i.test(ua)) {
      url = `https://maps.apple.com/?daddr=${latitude},${longitude}`;
    } else if (/android/i.test(ua)) {
      url = `geo:${latitude},${longitude}?q=${latitude},${longitude}(${encodeURIComponent(park.name)})`;
    } else {
      url = `https://www.openstreetmap.org/directions?to=${latitude}%2C${longitude}`;
    }
    window.open(url, '_blank', 'noopener');
  };

  const onUploadPhoto = (file: File | undefined) => {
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

  const infoRow = (
    icon: React.ReactNode,
    label: string,
    value?: React.ReactNode
  ) =>
    value ? (
      <div className="flex items-center gap-3 py-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-ink-700 dark:text-slate-300">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-xs text-slate-400">{label}</p>
          <p className="truncate text-sm font-medium">{value}</p>
        </div>
      </div>
    ) : null;

  return (
    <PageTransition>
      <button
        onClick={() => navigate('/parks')}
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand dark:text-slate-400"
      >
        <ArrowLeft size={15} />
        {t('parks.backToMap')}
      </button>

      <PageHeader
        title={park.name}
        subtitle={[park.address, park.city, park.region].filter(Boolean).join(', ') || undefined}
        action={
          <div className="flex items-center gap-2">
            <Button
              variant={favorite ? 'accent' : 'outline'}
              size="sm"
              onClick={() => toggleFavorite.mutate({ parkId: park.id, favorite: !favorite })}
            >
              <Heart size={15} fill={favorite ? 'currentColor' : 'none'} />
              {t(favorite ? 'parks.removeFavorite' : 'parks.addFavorite')}
            </Button>
            <Button size="sm" onClick={openNavigation}>
              <Navigation size={15} />
              {t('parks.navigate')}
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SportChips sports={park.sportTypes} />
        <VerificationBadge status={park.verificationStatus} />
        <Badge>{t(VISIBILITY_KEY[park.visibility])}</Badge>
        <Badge>
          {t('parks.source')}: {t(PARK_SOURCE_KEY[park.source])}
        </Badge>
        {distanceM !== null && (
          <Badge color="#2563EB">{formatDistance(distanceM, language)}</Badge>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Mini mappa */}
        <Card padded={false} className="h-64 overflow-hidden lg:col-span-2 lg:h-auto lg:min-h-[280px]">
          <ParkMap
            center={{ lat: park.latitude, lng: park.longitude, zoom: 16 }}
            markers={[
              {
                id: park.id,
                latitude: park.latitude,
                longitude: park.longitude,
                verified: park.verificationStatus === 'verified',
                favorite,
                color: sportMarkerColor(primarySport(park.sportTypes)),
                iconHtml: sportMarkerIcon(primarySport(park.sportTypes)),
              },
            ]}
          />
        </Card>

        <div className="space-y-4 lg:col-span-3">
          {park.description && (
            <Card>
              <p className="label">{t('parks.description')}</p>
              <p className="text-sm leading-relaxed">{park.description}</p>
            </Card>
          )}

          <ParkEquipmentSection parkId={park.id} equipmentTypes={park.equipmentTypes} />

          <Card className="divide-y divide-slate-100 dark:divide-ink-700">
            {infoRow(<MapPin size={16} />, t('parks.coordinates'),
              `${park.latitude.toFixed(5)}, ${park.longitude.toFixed(5)}`)}
            {infoRow(<Ticket size={16} />, t('parks.access'), t(ACCESS_KEY[park.accessType]))}
            {infoRow(<MapPin size={16} />, t('parks.surface'), t(SURFACE_KEY[park.surfaceType]))}
            {infoRow(
              <Lightbulb size={16} />,
              t('parks.lighting'),
              park.lighting === undefined ? undefined : t(park.lighting ? 'parks.lit' : 'parks.notLit')
            )}
            {infoRow(<Clock size={16} />, t('parks.hours'), park.openingHours)}
            {infoRow(<Clock size={16} />, t('parks.lastVerified'), fmtDate(park.lastVerifiedAt))}
            {infoRow(<Clock size={16} />, t('parks.lastSynced'), fmtDate(park.lastSyncedAt))}
          </Card>

          {/* Foto */}
          <Card>
            <div className="mb-2 flex items-center justify-between">
              <p className="label mb-0">{t('parks.photos')}</p>
              <label
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-ink-700 dark:text-slate-300 dark:hover:bg-ink-700',
                  uploadPhoto.isPending && 'pointer-events-none opacity-50'
                )}
              >
                {uploadPhoto.isPending ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ImagePlus size={14} />
                )}
                {t('parks.addPhoto')}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => onUploadPhoto(e.target.files?.[0])}
                />
              </label>
            </div>
            {photos.length === 0 && (
              <div className="overflow-hidden rounded-xl">
                <img
                  src={parkPlaceholderImage(park)}
                  alt={park.name}
                  className="aspect-[16/9] w-full object-cover"
                />
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {t('parks.placeholderCaption')}
                </p>
              </div>
            )}
            {photos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photos.map((photo) => (
                  <a
                    key={photo.id}
                    href={photo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="relative block aspect-square overflow-hidden rounded-xl bg-slate-100 dark:bg-ink-700"
                  >
                    <img
                      src={photo.thumbnailUrl ?? photo.url}
                      alt={park.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    {photo.moderationStatus === 'pending' && (
                      <span className="absolute inset-x-0 bottom-0 bg-amber-500/90 py-0.5 text-center text-[10px] font-medium text-white">
                        {t('parks.photoPending')}
                      </span>
                    )}
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">{t('common.empty')}</p>
            )}
          </Card>

          {/* Azioni: modifica / segnalazione */}
          <div className="flex flex-wrap gap-2">
            {isOwner ? (
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <PencilLine size={15} />
                {t('parks.editPark')}
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setReportOpen(true)}>
                <PencilLine size={15} />
                {t('parks.suggestEdit')}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
              <Flag size={15} />
              {t('parks.report')}
            </Button>
          </div>

          {park.source === 'openstreetmap' && (
            <p className="text-[11px] text-slate-400">{t('parks.osmAttribution')}</p>
          )}
        </div>
      </div>

      <ReportParkDialog parkId={park.id} open={reportOpen} onClose={() => setReportOpen(false)} />
      {editOpen && (
        <AddParkWizard open={editOpen} onClose={() => setEditOpen(false)} editPark={park} />
      )}
    </PageTransition>
  );
};
