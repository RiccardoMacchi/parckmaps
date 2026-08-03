import React from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Heart, Mail, MapPin } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { ParkListItem } from '@/components/parks/ParkListItem';
import { useTranslation } from '@/hooks/useTranslation';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import {
  useFavoriteParkIds,
  useFavoriteParks,
  useToggleFavorite,
} from '@/hooks/useParks';

// =====================================================================
// Pagina profilo: info base dell'account e lista dei luoghi preferiti.
// Vi si arriva dal menu della mappa toccando nome/email. Richiede l'accesso.
// =====================================================================
export const ProfilePage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const language = useUIStore((s) => s.language);
  const user = useAuthStore((s) => s.user);

  const { data: favorites = [], isLoading } = useFavoriteParks();
  const { data: favoriteIds = [] } = useFavoriteParkIds();
  const toggleFavorite = useToggleFavorite();
  const favoriteSet = new Set(favoriteIds);

  // Senza sessione la pagina non ha senso: si torna all'accesso.
  if (!user) return <Navigate to="/auth" replace />;

  const initial = user.name.charAt(0).toUpperCase();
  const memberSince = new Date(user.createdAt).toLocaleDateString(
    language === 'it' ? 'it-IT' : 'en-US',
    { year: 'numeric', month: 'long' }
  );

  return (
    <div
      className="h-full overflow-y-auto overscroll-contain bg-slate-50 dark:bg-ink"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto max-w-2xl px-4 py-6 lg:py-8">
        <div className="mb-6 flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate('/parks')}
            aria-label={t('parks.backToMap')}
            title={t('parks.backToMap')}
          >
            <ArrowLeft size={18} />
          </Button>
          <h1 className="font-display text-2xl font-bold tracking-tight">{t('profile.title')}</h1>
        </div>

        {/* Info account */}
        <Card className="mb-6 flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand text-xl font-bold text-white">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold">{user.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-slate-500 dark:text-slate-400">
              <Mail size={13} className="shrink-0" />
              <span className="truncate">{user.email}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
              <CalendarDays size={13} className="shrink-0" />
              {t('profile.memberSince')} {memberSince}
            </p>
          </div>
        </Card>

        {/* Luoghi preferiti */}
        <h2 className="mb-3 flex items-center gap-2 font-display font-semibold">
          <Heart size={18} className="text-amber-500" />
          {t('profile.favorites')}
          {favorites.length > 0 && (
            <span className="text-sm font-normal text-slate-400">({favorites.length})</span>
          )}
        </h2>

        {isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : favorites.length === 0 ? (
          <EmptyState
            icon={<MapPin size={26} />}
            title={t('profile.noFavorites')}
            description={t('profile.noFavoritesHint')}
          />
        ) : (
          <div className="space-y-3">
            {favorites.map((park) => (
              <ParkListItem
                key={park.id}
                park={park}
                favorite={favoriteSet.has(park.id)}
                onOpen={() =>
                  navigate('/parks', {
                    state: {
                      focusParkId: park.id,
                      lat: park.latitude,
                      lng: park.longitude,
                    },
                  })
                }
                onToggleFavorite={(id, favorite) =>
                  toggleFavorite.mutate({ parkId: id, favorite })
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ProfilePage;
