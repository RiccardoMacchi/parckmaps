import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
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
  onViewportChange?: (viewport: MapViewport) => void;
  onMarkerClick?: (id: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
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
      onViewportChange,
      onMarkerClick,
      onMapClick,
      className,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const providerRef = useRef<MapProvider | null>(null);

    // Callback in ref: gli event listener del provider restano stabili.
    const viewportCb = useRef(onViewportChange);
    const markerCb = useRef(onMarkerClick);
    const mapClickCb = useRef(onMapClick);
    viewportCb.current = onViewportChange;
    markerCb.current = onMarkerClick;
    mapClickCb.current = onMapClick;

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
      // Primo report del viewport per innescare il fetch iniziale.
      viewportCb.current?.(provider.getViewport());
      return () => {
        offViewport();
        offMarker();
        offMap();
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

    useImperativeHandle(ref, () => ({
      setCenter: (lat, lng, zoom) => providerRef.current?.setCenter(lat, lng, zoom),
      getViewport: () => providerRef.current?.getViewport() ?? null,
    }));

    return <div ref={containerRef} className={cn('h-full w-full', className)} />;
  }
);

ParkMap.displayName = 'ParkMap';
