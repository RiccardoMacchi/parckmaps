import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  createMapProvider,
  type MapMarkerData,
  type MapProvider,
  type MapProviderOptions,
  type MapViewport,
} from '@/services/parks/mapProvider';
import { cn } from '@/utils/cn';

// =====================================================================
// ParkMap — ponte React ↔ MapProvider. Nessun componente conosce
// MapLibre: tutto passa dall'astrazione.
// =====================================================================

export interface ParkMapHandle {
  setCenter: (lat: number, lng: number, zoom?: number) => void;
  getViewport: () => MapViewport | null;
}

interface ParkMapProps {
  center: { lat: number; lng: number; zoom: number };
  // Intro a globo stile Google Earth al primo mount (solo mappa grande).
  intro?: boolean;
  // Destinazione asincrona dell'intro (es. geolocalizzazione).
  introTarget?: MapProviderOptions['resolveIntroTarget'];
  markers: MapMarkerData[];
  userPosition?: { latitude: number; longitude: number; accuracyM?: number } | null;
  draftPosition?: { latitude: number; longitude: number } | null;
  // Card ancorata sopra un pin: il contenuto React è portato nel popup.
  popup?: { latitude: number; longitude: number; content: React.ReactNode } | null;
  onPopupClose?: () => void;
  onViewportChange?: (viewport: MapViewport) => void;
  onMarkerClick?: (id: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
  // Chiamata quando lo stile della mappa è caricato (per nascondere il loader).
  onReady?: () => void;
  className?: string;
}

export const ParkMap = forwardRef<ParkMapHandle, ParkMapProps>(
  (
    {
      center,
      intro,
      introTarget,
      markers,
      userPosition,
      draftPosition,
      popup,
      onPopupClose,
      onViewportChange,
      onMarkerClick,
      onMapClick,
      onReady,
      className,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const providerRef = useRef<MapProvider | null>(null);
    // Elemento stabile in cui React porta il contenuto del popup: MapLibre
    // lo sposta dentro la bolla, il portal ne mantiene vivo il contenuto.
    const popupElRef = useRef<HTMLDivElement | null>(null);
    if (!popupElRef.current) popupElRef.current = document.createElement('div');

    // Callback in ref: gli event listener del provider restano stabili.
    const viewportCb = useRef(onViewportChange);
    const markerCb = useRef(onMarkerClick);
    const mapClickCb = useRef(onMapClick);
    const popupCloseCb = useRef(onPopupClose);
    const readyCb = useRef(onReady);
    viewportCb.current = onViewportChange;
    markerCb.current = onMarkerClick;
    mapClickCb.current = onMapClick;
    popupCloseCb.current = onPopupClose;
    readyCb.current = onReady;

    useEffect(() => {
      if (!containerRef.current) return;
      const provider = createMapProvider();
      provider.mount(containerRef.current, {
        centerLat: center.lat,
        centerLng: center.lng,
        zoom: center.zoom,
        introAnimation: intro,
        resolveIntroTarget: introTarget,
      });
      providerRef.current = provider;
      const offViewport = provider.onViewportChange((v) => viewportCb.current?.(v));
      const offMarker = provider.onMarkerClick((id) => markerCb.current?.(id));
      const offMap = provider.onMapClick((lat, lng) => mapClickCb.current?.(lat, lng));
      const offPopup = provider.onPopupClose(() => popupCloseCb.current?.());
      const offReady = provider.onReady(() => readyCb.current?.());
      // Primo report del viewport per innescare il fetch iniziale.
      viewportCb.current?.(provider.getViewport());

      // MapLibre misura il container al mount: se la dimensione si assesta
      // dopo (altezza --app-height su iOS, pannello mostrato/nascosto, font
      // caricati) il canvas resterebbe di dimensione errata — niente resize
      // di finestra a correggerlo. Un ResizeObserver lo tiene al 100%.
      const container = containerRef.current;
      const ro = new ResizeObserver(() => provider.invalidateSize());
      if (container) ro.observe(container);

      return () => {
        ro.disconnect();
        offViewport();
        offMarker();
        offMap();
        offPopup();
        offReady();
        provider.destroy();
        providerRef.current = null;
      };
      // Mount una sola volta: il centro successivo si cambia via handle.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      providerRef.current?.setMarkers(markers);
    }, [markers]);

    useEffect(() => {
      const provider = providerRef.current;
      if (!provider) return;
      if (userPosition) {
        provider.setUserPosition(
          userPosition.latitude,
          userPosition.longitude,
          userPosition.accuracyM
        );
      } else {
        provider.clearUserPosition();
      }
    }, [userPosition]);

    useEffect(() => {
      const provider = providerRef.current;
      if (!provider) return;
      if (draftPosition) {
        provider.setDraftMarker(draftPosition.latitude, draftPosition.longitude);
      } else {
        provider.clearDraftMarker();
      }
    }, [draftPosition]);

    // Apertura/chiusura/spostamento del popup in base alla prop.
    useEffect(() => {
      const provider = providerRef.current;
      if (!provider) return;
      if (popup) {
        provider.setPopup({
          lat: popup.latitude,
          lng: popup.longitude,
          element: popupElRef.current as HTMLElement,
        });
      } else {
        provider.setPopup(null);
      }
    }, [popup]);

    useImperativeHandle(ref, () => ({
      setCenter: (lat, lng, zoom) => providerRef.current?.setCenter(lat, lng, zoom),
      getViewport: () => providerRef.current?.getViewport() ?? null,
    }));

    return (
      <>
        <div ref={containerRef} className={cn('h-full w-full', className)} />
        {popup && popupElRef.current
          ? createPortal(popup.content, popupElRef.current)
          : null}
      </>
    );
  }
);

ParkMap.displayName = 'ParkMap';
