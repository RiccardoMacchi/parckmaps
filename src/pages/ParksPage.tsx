import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Crosshair,
  Globe,
  List,
  Loader2,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { Logo, Wordmark } from '@/components/ui/Logo';
import { ParkMap, type ParkMapHandle } from '@/components/parks/ParkMap';
import { ParkSearchBar } from '@/components/parks/ParkSearchBar';
import { ParkListItem } from '@/components/parks/ParkListItem';
import { SportFilterBar } from '@/components/parks/SportFilterBar';
import {
  activeFilterCount,
  ParkFiltersSheet,
} from '@/components/parks/ParkFiltersSheet';
import { AddParkWizard } from '@/components/parks/AddParkWizard';
import { ParkPopupCard } from '@/components/parks/ParkPopupCard';
import { useTranslation } from '@/hooks/useTranslation';
import { useUIStore } from '@/store/uiStore';
import { useParkStore } from '@/store/parkStore';
import { useAuthStore } from '@/store/authStore';
import { useToastStore } from '@/store/toastStore';
import {
  useFavoriteParkIds,
  useNearbyParks,
  useParksInBBox,
  useSportCatalog,
  useToggleFavorite,
} from '@/hooks/useParks';
import { isSupabaseEnabled } from '@/services/supabase';
import { locationService, LocationError, type UserPosition } from '@/services/parks/locationService';
import type { MapViewport } from '@/services/parks/mapProvider';
import { bboxContains, expandBBox, formatDistance, haversineM } from '@/utils/geo';
import { sportMarkerColor, sportMarkerIcon } from '@/utils/sportMarker';
import { sportLabel } from '@/utils/sports';
import type { BBox, Park, SportType } from '@/types/parks';

// =====================================================================
// Schermata principale: mappa a tutto schermo con barra dei filtri sport,
// ricerca, geolocalizzazione, aggiunta guidata e vista elenco a scomparsa.
// =====================================================================

// L'intro a globo (stile Google Earth) si vede una volta per sessione:
// tornando dalla pagina di dettaglio la mappa parte già sulla zona.
let globeIntroShown = false;

// Menu flottante (in alto a destra) che sostituisce la topbar sulla mappa
// a schermo intero: tema, lingua, impostazioni, logout.
const MapMenu: React.FC = () => {
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setLanguage = useUIStore((s) => s.setLanguage);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Menu"
        className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white/90 text-slate-600 shadow-md backdrop-blur transition hover:bg-white dark:border-ink-700 dark:bg-ink-800/90 dark:text-slate-200"
      >
        <Menu size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="card-elevated absolute right-0 z-20 mt-2 w-56 p-2"
            >
              {user && (
                <button
                  onClick={() => {
                    setOpen(false);
                    navigate('/profile');
                  }}
                  className="w-full border-b border-slate-100 px-3 py-2 text-left transition hover:bg-slate-100 dark:border-ink-700 dark:hover:bg-ink-800"
                >
                  <p className="truncate text-sm font-semibold">{user.name}</p>
                  {user.email && <p className="truncate text-xs text-slate-400">{user.email}</p>}
                </button>
              )}
              <button
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-ink-800"
                onClick={() => toggleTheme()}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                {t(theme === 'dark' ? 'settings.light' : 'settings.dark')}
              </button>
              <button
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-ink-800"
                onClick={() => setLanguage(language === 'it' ? 'en' : 'it')}
              >
                <Globe size={16} /> {language === 'it' ? 'English' : 'Italiano'}
              </button>
              <button
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-ink-800"
                onClick={() => {
                  setOpen(false);
                  navigate('/settings');
                }}
              >
                <Settings size={16} /> {t('nav.settings')}
              </button>
              {user ? (
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                  onClick={() => {
                    setOpen(false);
                    void logout();
                  }}
                >
                  <LogOut size={16} /> {t('auth.logout')}
                </button>
              ) : (
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-brand hover:bg-brand/10"
                  onClick={() => {
                    setOpen(false);
                    navigate('/auth');
                  }}
                >
                  <LogIn size={16} /> {t('auth.loginCta')}
                </button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export const ParksPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const language = useUIStore((s) => s.language);
  const toast = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);

  // Le azioni che scrivono richiedono l'accesso: senza sessione si va al login.
  const requireAuth = (): boolean => {
    if (user) return true;
    navigate('/auth');
    return false;
  };

  const mapCenter = useParkStore((s) => s.mapCenter);
  const setMapCenter = useParkStore((s) => s.setMapCenter);
  const viewMode = useParkStore((s) => s.viewMode);
  const setViewMode = useParkStore((s) => s.setViewMode);
  const filters = useParkStore((s) => s.filters);
  const setFilters = useParkStore((s) => s.setFilters);
  const resetFilters = useParkStore((s) => s.resetFilters);

  const mapRef = useRef<ParkMapHandle>(null);
  const debounceRef = useRef<number | null>(null);
  const playIntro = useRef(!globeIntroShown).current;
  useEffect(() => {
    globeIntroShown = true;
  }, []);

  // Loader iniziale con il logo: copre il primo caricamento della mappa e
  // sparisce quando lo stile è pronto (min 600ms per non lampeggiare, con un
  // tetto di sicurezza offline), rivelando poi l'animazione del globo.
  const [mapReady, setMapReady] = useState(false);
  const introMountRef = useRef(Date.now());
  const handleMapReady = useCallback(() => {
    const wait = Math.max(0, 1200 - (Date.now() - introMountRef.current));
    window.setTimeout(() => setMapReady(true), wait);
  }, []);
  useEffect(() => {
    const t = window.setTimeout(() => setMapReady(true), 4000);
    return () => window.clearTimeout(t);
  }, []);
  const showIntroLoader = playIntro && !mapReady;

  // Primo punto dell'intro: la posizione dell'utente. Il globo attende
  // la geolocalizzazione (entro il tetto del provider); permesso negato
  // o lento → si atterra sull'ultima area salvata, senza toast.
  const introLandingRef = useRef<{ lat: number; lng: number } | null>(null);
  const introTarget = useCallback(async () => {
    const posPromise = locationService.getCurrentPosition();
    const pos = await Promise.race([
      posPromise.catch(() => null),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 5500)),
    ]);
    if (pos) {
      setUserPosition(pos);
      introLandingRef.current = { lat: pos.latitude, lng: pos.longitude };
      return { lat: pos.latitude, lng: pos.longitude, zoom: 14 };
    }
    void posPromise.then(setUserPosition).catch(() => undefined);
    return null;
  }, []);

  // Bbox effettivamente interrogato (non segue ogni micro-pan).
  const [searchedBBox, setSearchedBBox] = useState<BBox | null>(null);
  const [mapMoved, setMapMoved] = useState(false);
  const [userPosition, setUserPosition] = useState<UserPosition | null>(null);
  const [locating, setLocating] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Arrivo dalla pagina profilo su un preferito: centra la mappa sul luogo
  // e lo seleziona (la card compare appena il luogo rientra nei risultati).
  const location = useLocation();
  const focusHandledRef = useRef(false);
  useEffect(() => {
    if (focusHandledRef.current) return;
    const st = location.state as
      | { focusParkId?: string; lat?: number; lng?: number }
      | null;
    if (st?.focusParkId && typeof st.lat === 'number' && typeof st.lng === 'number') {
      focusHandledRef.current = true;
      setViewMode('map');
      setSelectedId(st.focusParkId);
      const { lat, lng } = st;
      requestAnimationFrame(() => mapRef.current?.setCenter(lat, lng, 15));
    }
  }, [location.state, setViewMode]);

  // Le query girano solo con il backend configurato: senza Supabase la
  // mappa resta comunque navigabile (il mappamondo è il fulcro dell'app).
  const bboxQuery = useParksInBBox(isSupabaseEnabled ? searchedBBox : null, filters);
  const nearbyQuery = useNearbyParks(
    isSupabaseEnabled && userPosition
      ? { latitude: userPosition.latitude, longitude: userPosition.longitude }
      : null,
    filters
  );
  const { data: favoriteIds = [] } = useFavoriteParkIds();
  const toggleFavorite = useToggleFavorite();
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const onViewportChange = useCallback(
    (viewport: MapViewport) => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        setMapCenter(viewport.centerLat, viewport.centerLng, viewport.zoom);
        const landing = introLandingRef.current;
        if (
          landing &&
          Math.abs(viewport.centerLat - landing.lat) < 0.01 &&
          Math.abs(viewport.centerLng - landing.lng) < 0.01
        ) {
          introLandingRef.current = null;
          setSearchedBBox(expandBBox(viewport.bbox, 1.2));
          setMapMoved(false);
          return;
        }
        setSearchedBBox((current) => {
          if (current === null) return expandBBox(viewport.bbox, 1.2);
          setMapMoved(!bboxContains(current, viewport.bbox));
          return current;
        });
      }, 400);
    },
    [setMapCenter]
  );

  const searchThisArea = () => {
    const viewport = mapRef.current?.getViewport();
    if (!viewport) return;
    setSearchedBBox(expandBBox(viewport.bbox, 1.2));
    setMapMoved(false);
  };

  const locateMe = async () => {
    setLocating(true);
    try {
      const pos = await locationService.getCurrentPosition();
      setUserPosition(pos);
      mapRef.current?.setCenter(pos.latitude, pos.longitude, 14);
    } catch (err) {
      const code = err instanceof LocationError ? err.code : 'unavailable';
      toast(
        t(code === 'permission_denied' ? 'parks.locationDenied' : 'parks.locationUnavailable'),
        'warning'
      );
    } finally {
      setLocating(false);
    }
  };

  const setSports = (sports: SportType[]) => setFilters({ ...filters, sports });

  const withDistance = useCallback(
    (parks: Park[]): Park[] => {
      if (!userPosition) return parks;
      return parks.map((p) => ({
        ...p,
        distanceM:
          p.distanceM ??
          haversineM(userPosition.latitude, userPosition.longitude, p.latitude, p.longitude),
      }));
    },
    [userPosition]
  );

  // Filtro sport client-side: un luogo passa se offre almeno uno degli sport
  // selezionati (vuoto = tutti). La colonna `sports` è testo, già tradotta in
  // SportType[] dal repository, quindi qui è un semplice confronto d'insieme.
  const matchesSports = useCallback(
    (park: Park): boolean =>
      filters.sports.length === 0 ||
      park.sportTypes.some((s) => filters.sports.includes(s)),
    [filters.sports]
  );

  const mapParks = useMemo(() => {
    let parks = bboxQuery.data ?? [];
    parks = parks.filter(matchesSports);
    if (filters.onlyFavorites) parks = parks.filter((p) => favoriteSet.has(p.id));
    return parks;
  }, [bboxQuery.data, matchesSports, filters.onlyFavorites, favoriteSet]);

  // Catalogo sport dei FILTRI: GLOBALE dal DB (tutti gli slug presenti,
  // ovunque siano), così ogni sport è filtrabile anche se fuori dall'area
  // visibile. Vi si uniscono gli sport dei luoghi caricati (fallback se il
  // catalogo non è ancora disponibile) e quelli già selezionati.
  const { data: sportCatalog = [] } = useSportCatalog(isSupabaseEnabled);
  const availableSports = useMemo(() => {
    const set = new Set<SportType>(sportCatalog);
    for (const s of filters.sports) set.add(s);
    for (const p of bboxQuery.data ?? []) for (const s of p.sportTypes) set.add(s);
    for (const p of nearbyQuery.data?.parks ?? []) for (const s of p.sportTypes) set.add(s);
    return Array.from(set).sort((a, b) => sportLabel(a).localeCompare(sportLabel(b)));
  }, [sportCatalog, bboxQuery.data, nearbyQuery.data, filters.sports]);

  const listParks = useMemo(() => {
    const base = userPosition && nearbyQuery.data ? nearbyQuery.data.parks : mapParks;
    const filtered = base.filter(matchesSports);
    const parks = withDistance(
      filters.onlyFavorites ? filtered.filter((p) => favoriteSet.has(p.id)) : filtered
    );
    return [...parks].sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity));
  }, [userPosition, nearbyQuery.data, mapParks, matchesSports, withDistance, filters.onlyFavorites, favoriteSet]);

  const markers = useMemo(
    () =>
      mapParks.map((p) => ({
        id: p.id,
        latitude: p.latitude,
        longitude: p.longitude,
        verified: p.verificationStatus === 'verified',
        favorite: favoriteSet.has(p.id),
        // Fino a 4 sport sul pin (icona + colore per ciascuno).
        sports: (p.sportTypes.length ? p.sportTypes : ['other'])
          .slice(0, 4)
          .map((s) => ({ iconHtml: sportMarkerIcon(s), color: sportMarkerColor(s) })),
      })),
    [mapParks, favoriteSet]
  );

  const onToggleFavorite = (parkId: string, favorite: boolean) => {
    if (!requireAuth()) return;
    toggleFavorite.mutate({ parkId, favorite });
  };

  const openWizard = () => {
    if (requireAuth()) setWizardOpen(true);
  };

  // Da un elemento dell'elenco: torna alla mappa, centra sul luogo e apre
  // la sua card ancorata al pin (non esiste più la pagina di dettaglio).
  const openOnMap = (park: Park) => {
    setViewMode('map');
    setSelectedId(park.id);
    mapRef.current?.setCenter(park.latitude, park.longitude, 15);
  };

  // Luogo selezionato = card ancorata al pin. Se esce dai risultati (filtri
  // o pan) la selezione decade e la card si chiude da sola.
  const selectedPark = useMemo(
    () => mapParks.find((p) => p.id === selectedId) ?? null,
    [mapParks, selectedId]
  );

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const loadError = bboxQuery.isError || (viewMode === 'list' && nearbyQuery.isError);
  const errorMessage = (bboxQuery.error ?? nearbyQuery.error)?.message ?? '';
  const migrationMissing =
    /(could not find|does not exist|schema cache).*(parks|schema cache)/i.test(errorMessage);
  const loading =
    (viewMode === 'map' && bboxQuery.isFetching) ||
    (viewMode === 'list' && (bboxQuery.isLoading || nearbyQuery.isFetching));
  const filterCount = activeFilterCount(filters);
  const showList = viewMode === 'list';

  // Pannello superiore: ricerca, barra sport e controlli globali (menu).
  const topOverlay = (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 space-y-2 px-3 pt-3"
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
    >
      <div className="pointer-events-auto flex items-start gap-2">
        <div className="w-full max-w-md flex-1">
          <ParkSearchBar
            onPick={(r) => {
              setViewMode('map');
              mapRef.current?.setCenter(r.latitude, r.longitude, 14);
            }}
          />
        </div>
        <Button
          variant="outline"
          size="icon"
          className="shrink-0 border-slate-200 bg-white/90 shadow-md backdrop-blur dark:border-ink-700 dark:bg-ink-800/90"
          onClick={() => setFiltersOpen(true)}
          aria-label={t('parks.filters')}
        >
          <SlidersHorizontal size={18} />
          {filterCount > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] text-white">
              {filterCount}
            </span>
          )}
        </Button>
        <MapMenu />
      </div>

      <div className="pointer-events-auto">
        <SportFilterBar
          available={availableSports}
          selected={filters.sports}
          onChange={setSports}
        />
      </div>
    </div>
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-100 dark:bg-ink">
      <ParkMap
        ref={mapRef}
        className="absolute inset-0"
        center={mapCenter}
        intro={playIntro}
        introTarget={playIntro ? introTarget : undefined}
        markers={markers}
        userPosition={userPosition}
        onReady={handleMapReady}
        onViewportChange={onViewportChange}
        onMarkerClick={(id) => setSelectedId(id)}
        popup={
          selectedPark
            ? {
                latitude: selectedPark.latitude,
                longitude: selectedPark.longitude,
                content: (
                  <ParkPopupCard
                    park={selectedPark}
                    favorite={favoriteSet.has(selectedPark.id)}
                    onToggleFavorite={onToggleFavorite}
                    onClose={() => setSelectedId(null)}
                    requireAuth={requireAuth}
                  />
                ),
              }
            : null
        }
        onPopupClose={() => setSelectedId(null)}
      />

      {topOverlay}

      {/* Avviso backend non configurato: la mappa resta comunque esplorabile. */}
      {!isSupabaseEnabled && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center px-4">
          <span className="pointer-events-auto max-w-md rounded-xl bg-amber-50/95 px-4 py-2 text-center text-xs text-amber-700 shadow-lg backdrop-blur dark:bg-amber-500/15 dark:text-amber-300">
            {t('parks.supabaseRequired')}
          </span>
        </div>
      )}

      {/* Errore di rete / caricamento (con backend attivo). */}
      {isSupabaseEnabled && (isOffline || loadError) && (
        <div className="absolute inset-x-3 top-28 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-sm text-amber-700 shadow-lg backdrop-blur dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
          <div className="flex items-start gap-2">
            <WifiOff size={16} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p>{t(isOffline ? 'parks.offline' : 'parks.loadError')}</p>
              {!isOffline && migrationMissing && (
                <p className="mt-1 text-xs opacity-90">{t('parks.migrationHint')}</p>
              )}
              {/* Dettaglio tecnico dell'errore: aiuta a diagnosticare la
                  configurazione del backend (RPC/schema/RLS mancanti). */}
              {!isOffline && errorMessage && (
                <p className="mt-1 break-words text-[11px] opacity-70">{errorMessage}</p>
              )}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void bboxQuery.refetch();
              void nearbyQuery.refetch();
            }}
          >
            <RefreshCw size={14} />
          </Button>
        </div>
      )}

      {/* Cerca in questa zona */}
      {!showList && mapMoved && isSupabaseEnabled && (
        <div className="absolute left-1/2 top-28 z-20 -translate-x-1/2">
          <Button size="sm" onClick={searchThisArea} className="shadow-lg">
            <RefreshCw size={14} />
            {t('parks.searchArea')}
          </Button>
        </div>
      )}

      {loading && !showList && (
        <div className="absolute left-3 top-28 z-20 rounded-xl bg-white/90 p-2 shadow dark:bg-ink-800/90">
          <Loader2 size={16} className="animate-spin text-brand" />
        </div>
      )}

      {/* Controlli flottanti in basso a destra */}
      <div className="absolute bottom-6 right-3 z-20 flex flex-col gap-2"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <Button
          variant="outline"
          size="icon"
          className="bg-white shadow-lg dark:bg-ink-800"
          onClick={() => setViewMode(showList ? 'map' : 'list')}
          aria-label={t(showList ? 'parks.map' : 'parks.list')}
          title={t(showList ? 'parks.map' : 'parks.list')}
        >
          {showList ? <MapIcon size={18} /> : <List size={18} />}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="bg-white shadow-lg dark:bg-ink-800"
          onClick={() => void locateMe()}
          disabled={locating}
          aria-label={t('parks.locateMe')}
          title={t('parks.locateMe')}
        >
          {locating ? <Loader2 size={18} className="animate-spin" /> : <Crosshair size={18} />}
        </Button>
        <Button
          size="icon"
          className="shadow-lg"
          onClick={openWizard}
          aria-label={t('parks.addPark')}
          title={t('parks.addPark')}
        >
          <Plus size={20} />
        </Button>
      </div>

      {!showList && isSupabaseEnabled && mapParks.length === 0 && bboxQuery.isSuccess && !loading && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center">
          <span className="rounded-xl bg-white/90 px-4 py-2 text-xs text-slate-600 shadow dark:bg-ink-800/90 dark:text-slate-300">
            {t('parks.noResults')}
          </span>
        </div>
      )}

      {/* Vista elenco: pannello a scomparsa dal basso, sopra la mappa. */}
      <AnimatePresence>
        {showList && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="absolute inset-x-0 bottom-0 z-30 flex max-h-[72%] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl dark:border-ink-700 dark:bg-ink-900"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex items-center justify-between px-4 pb-2 pt-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void locateMe()}
                  disabled={locating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-ink-700 dark:text-slate-300"
                >
                  {locating ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Crosshair size={14} />
                  )}
                  {t('parks.nearby')}
                </button>
                {userPosition && nearbyQuery.data && nearbyQuery.data.radiusM > 10_000 && (
                  <Badge>
                    {t('parks.radiusExtended')} {formatDistance(nearbyQuery.data.radiusM, language)}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">
                  {listParks.length} {t('parks.results')}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setViewMode('map')}
                  aria-label={t('parks.map')}
                >
                  <X size={18} />
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-4">
              {loading && listParks.length === 0 ? (
                [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)
              ) : listParks.length === 0 ? (
                <EmptyState
                  icon={<MapPin size={26} />}
                  title={t(userPosition ? 'parks.nearbyEmpty' : 'parks.noResults')}
                  description={t('parks.noResultsHint')}
                  action={
                    <Button onClick={openWizard}>
                      <Plus size={16} />
                      {t('parks.addPark')}
                    </Button>
                  }
                />
              ) : (
                listParks.map((park) => (
                  <ParkListItem
                    key={park.id}
                    park={park}
                    favorite={favoriteSet.has(park.id)}
                    onOpen={() => openOnMap(park)}
                    onToggleFavorite={onToggleFavorite}
                  />
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ParkFiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        available={availableSports}
        onChange={setFilters}
        onReset={resetFilters}
      />

      {wizardOpen && (
        <AddParkWizard
          open={wizardOpen}
          onClose={() => setWizardOpen(false)}
          onCreated={(park) => openOnMap(park)}
        />
      )}

      {/* Loader iniziale con logo: sopra la mappa finché lo stile non è pronto,
          poi sfuma rivelando l'animazione del globo. */}
      <AnimatePresence>
        {showIntroLoader && (
          <motion.div
            key="intro-loader"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="absolute inset-0 z-40 grid place-items-center bg-slate-50 dark:bg-ink"
          >
            <div className="flex flex-col items-center gap-3">
              <Logo size={64} className="rounded-2xl" />
              <Wordmark />
              <Loader2 size={18} className="mt-1 animate-spin text-brand" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
