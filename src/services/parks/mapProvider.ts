import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  type GeoJSONSource,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import Supercluster from 'supercluster';
import type { BBox } from '@/types/parks';

// =====================================================================
// MapProvider — astrazione del provider cartografico. La UI parla solo
// con questa interfaccia: MapLibre GL (tile vettoriali + globo) è un
// dettaglio implementativo sostituibile (Leaflet, Google Maps, ...).
// =====================================================================

export interface MapMarkerData {
  id: string;
  latitude: number;
  longitude: number;
  verified: boolean;
  favorite: boolean;
  // Sport praticabili nel luogo: fino a 4 icone (SVG) con relativo colore.
  // Con un solo sport il pin è la classica goccia colorata; con più sport
  // diventa una "pill" con le icone affiancate.
  sports: { iconHtml: string; color: string }[];
}

export interface MapViewport {
  centerLat: number;
  centerLng: number;
  zoom: number;
  bbox: BBox;
}

export interface MapProviderOptions {
  centerLat: number;
  centerLng: number;
  zoom: number;
  // Se true la mappa parte dal globo e "atterra" sul centro richiesto
  // (stile Google Earth). L'animazione è saltata con reduced-motion e
  // interrompibile con qualsiasi interazione utente.
  introAnimation?: boolean;
  // Destinazione asincrona dell'intro (es. geolocalizzazione): il globo
  // resta in attesa finché non risolve; null/timeout → si atterra sul
  // centro richiesto nelle opzioni.
  resolveIntroTarget?: () => Promise<{ lat: number; lng: number; zoom: number } | null>;
}

export interface MapProvider {
  mount(container: HTMLElement, options: MapProviderOptions): void;
  destroy(): void;
  setMarkers(markers: MapMarkerData[]): void;
  setUserPosition(lat: number, lng: number, accuracyM?: number): void;
  clearUserPosition(): void;
  setDraftMarker(lat: number, lng: number): void;
  clearDraftMarker(): void;
  setCenter(lat: number, lng: number, zoom?: number): void;
  getViewport(): MapViewport;
  onViewportChange(cb: (viewport: MapViewport) => void): () => void;
  onMarkerClick(cb: (id: string) => void): () => void;
  onMapClick(cb: (lat: number, lng: number) => void): () => void;
  // Popup ancorato a un punto (card sopra il pin). L'elemento è fornito
  // dalla UI (React vi porta dentro il proprio contenuto). null = chiudi.
  setPopup(data: { lat: number; lng: number; element: HTMLElement } | null): void;
  onPopupClose(cb: () => void): () => void;
  // Notifica quando lo stile della mappa è caricato (mappa pronta a disegnare).
  onReady(cb: () => void): () => void;
  invalidateSize(): void;
}

// Stile vettoriale configurabile. Default: OpenFreeMap "Liberty", nitido
// e dettagliato (strade, edifici, POI) senza API key. L'attribuzione
// OpenStreetMap arriva dallo stile stesso ed è sempre visibile.
const MAP_STYLE_URL =
  (import.meta.env.VITE_PARKS_MAP_STYLE_URL as string | undefined) ??
  'https://tiles.openfreemap.org/styles/liberty';

// Retrocompatibilità: se è configurato un tile server raster classico
// ({z}/{x}/{y}) lo si usa al posto dello stile vettoriale.
const RASTER_TILE_URL = import.meta.env.VITE_PARKS_TILE_URL as string | undefined;
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

const rasterStyle = (tileUrl: string): StyleSpecification => ({
  version: 8,
  sources: {
    raster: {
      type: 'raster',
      tiles: [tileUrl],
      tileSize: 256,
      maxzoom: 19,
      attribution: OSM_ATTRIBUTION,
    },
  },
  layers: [{ id: 'raster', type: 'raster', source: 'raster' }],
});

const mapStyle = (): string | StyleSpecification =>
  RASTER_TILE_URL ? rasterStyle(RASTER_TILE_URL) : MAP_STYLE_URL;

// Parametri dell'intro a globo.
const INTRO_GLOBE_ZOOM = 0.7;
const INTRO_PAUSE_MS = 500;
const INTRO_FLY_MS = 3600;
const INTRO_SAFETY_MS = 20_000;
// Attesa massima della destinazione asincrona (geolocalizzazione).
const INTRO_TARGET_WAIT_MS = 6_000;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type ClusterProps = {
  markerId: string;
  verified: boolean;
  favorite: boolean;
  sports: { iconHtml: string; color: string }[];
};

// I marker sono elementi DOM: MapLibre applica il proprio transform al
// wrapper, il nodo interno resta libero di usare transform CSS propri.
const markerElement = (html: string): HTMLDivElement => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};

const parkMarkerHtml = (props: ClusterProps) => {
  const sports = props.sports.length
    ? props.sports.slice(0, 4)
    : [{ iconHtml: '', color: '#64748b' }];

  // Un solo sport: goccia colorata classica con icona bianca al centro.
  if (sports.length === 1) {
    const s = sports[0];
    const cls =
      (props.verified ? ' park-marker--verified' : '') +
      (props.favorite ? ' park-marker--favorite' : '');
    return (
      `<div class="park-marker${cls}" style="--marker-color:${s.color}">` +
      `<span class="park-marker__icon">${s.iconHtml}</span></div>`
    );
  }

  // Più sport: "pill" con le icone affiancate, ciascuna nel colore dello sport.
  const icons = sports
    .map((s) => `<span class="park-pill__icon" style="color:${s.color}">${s.iconHtml}</span>`)
    .join('');
  const cls = props.favorite ? ' park-pill--favorite' : '';
  return `<div class="park-pill${cls}">${icons}<span class="park-pill__tip"></span></div>`;
};

// Poligono approssimato di un cerchio in metri (per il raggio di
// accuratezza GPS): MapLibre non ha un equivalente di L.circle.
const circleFeature = (
  lat: number,
  lng: number,
  radiusM: number
): GeoJSON.Feature<GeoJSON.Polygon> => {
  const points = 64;
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  const ring: [number, number][] = [];
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI;
    ring.push([lng + dLng * Math.sin(angle), lat + dLat * Math.cos(angle)]);
  }
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {},
  };
};

const EMPTY_COLLECTION: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

export class MapLibreMapProvider implements MapProvider {
  private map: MapLibreMap | null = null;
  private container: HTMLElement | null = null;
  private cluster: Supercluster<ClusterProps> | null = null;
  private clusterMarkers: Marker[] = [];
  private userMarker: Marker | null = null;
  private draftMarker: Marker | null = null;
  private popup: Popup | null = null;
  private popupCloseCbs = new Set<() => void>();
  private suppressPopupClose = false;
  private accuracy: { lat: number; lng: number; radiusM: number } | null = null;
  private styleReady = false;
  private introActive = false;
  private introViewport: MapViewport | null = null;
  private introTimer: number | null = null;
  private markerClickCbs = new Set<(id: string) => void>();
  private viewportCbs = new Set<(viewport: MapViewport) => void>();
  private readyCbs = new Set<() => void>();

  mount(container: HTMLElement, options: MapProviderOptions): void {
    this.container = container;
    this.map = new MapLibreMap({
      container,
      style: mapStyle(),
      center: [options.centerLng, options.centerLat],
      zoom: options.zoom,
      maxZoom: 19,
      attributionControl: { compact: true },
    });
    this.map.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');

    // Il clustering si ricalcola a ogni fine spostamento/zoom; il
    // viewport si notifica solo fuori dall'intro (la pagina non deve
    // interrogare/persistere le viste transitorie dell'animazione).
    this.map.on('moveend', () => {
      this.renderClusters();
      this.updateSpaceBackdrop();
      if (!this.introActive) this.emitViewport();
    });
    this.map.on('move', () => this.updateSpaceBackdrop());

    this.map.on('style.load', () => {
      this.styleReady = true;
      // Proiezione a globo: alle quote basse la Terra è una sfera con
      // atmosfera, avvicinandosi si passa alla vista piana classica.
      this.map!.setProjection({ type: 'globe' });
      this.map!.setSky({
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
      });
      this.applyAccuracyCircle();
      this.readyCbs.forEach((cb) => cb());
      if (this.introActive) this.runIntro(options);
    });

    if (options.introAnimation && !prefersReducedMotion()) {
      this.introActive = true;
      // Durante l'intro la vista "logica" resta quella di destinazione:
      // fetch e stato persistito non vedono mai il globo.
      this.introViewport = this.computeViewport();
      const cancel = () => this.cancelIntro();
      this.map.on('mousedown', cancel);
      this.map.on('touchstart', cancel);
      this.map.on('wheel', cancel);
      this.map.on('error', () => this.endIntro());
      this.introTimer = window.setTimeout(() => this.endIntro(), INTRO_SAFETY_MS);
    }
    this.updateSpaceBackdrop();
  }

  private runIntro(options: MapProviderOptions): void {
    const map = this.map;
    if (!map) return;
    // Vista di partenza: globo intero, ruotato a ovest della meta così
    // la Terra "gira" verso di noi prima della picchiata.
    map.jumpTo({
      center: [options.centerLng - 40, options.centerLat * 0.4],
      zoom: INTRO_GLOBE_ZOOM,
    });
    // Il globo resta in attesa della destinazione asincrona (es. GPS),
    // con un tetto massimo: oltre si atterra sul centro di default.
    const fallback = { lat: options.centerLat, lng: options.centerLng, zoom: options.zoom };
    const targetPromise = options.resolveIntroTarget
      ? Promise.race([
          options.resolveIntroTarget().catch(() => null),
          new Promise<null>((resolve) =>
            window.setTimeout(() => resolve(null), INTRO_TARGET_WAIT_MS)
          ),
        ])
      : Promise.resolve(null);
    const startedAt = Date.now();
    void targetPromise.then((resolved) => {
      if (!this.introActive || !this.map) return;
      const target = resolved ?? fallback;
      // Pausa minima sul globo anche se la destinazione arriva subito.
      const delay = Math.max(0, INTRO_PAUSE_MS - (Date.now() - startedAt));
      window.setTimeout(() => {
        if (!this.introActive || !this.map) return;
        this.map.once('moveend', () => this.endIntro());
        this.map.flyTo({
          center: [target.lng, target.lat],
          zoom: target.zoom,
          duration: INTRO_FLY_MS,
          curve: 1.3,
          essential: true,
        });
      }, delay);
    });
  }

  private cancelIntro(): void {
    if (!this.introActive) return;
    this.map?.stop();
    this.endIntro();
  }

  private endIntro(): void {
    if (!this.introActive) return;
    this.introActive = false;
    this.introViewport = null;
    if (this.introTimer !== null) {
      window.clearTimeout(this.introTimer);
      this.introTimer = null;
    }
    this.emitViewport();
  }

  // Con lo stile non caricato (offline) MapLibre non esegue le
  // animazioni di camera: si salta direttamente alla destinazione.
  private flyOrJump(center: [number, number], zoom: number, duration: number): void {
    if (!this.map) return;
    if (this.styleReady) {
      this.map.flyTo({ center, zoom, duration });
    } else {
      this.map.jumpTo({ center, zoom });
    }
  }

  // Sfondo "spazio" dietro la sfera quando si vede il globo.
  private updateSpaceBackdrop(): void {
    if (!this.map || !this.container) return;
    this.container.classList.toggle('park-map--space', this.map.getZoom() < 4);
  }

  destroy(): void {
    if (this.introTimer !== null) window.clearTimeout(this.introTimer);
    this.introTimer = null;
    this.introActive = false;
    this.introViewport = null;
    this.clusterMarkers.forEach((m) => m.remove());
    this.clusterMarkers = [];
    this.suppressPopupClose = true;
    this.popup?.remove();
    this.popup = null;
    this.suppressPopupClose = false;
    this.popupCloseCbs.clear();
    this.userMarker?.remove();
    this.userMarker = null;
    this.draftMarker?.remove();
    this.draftMarker = null;
    this.accuracy = null;
    this.cluster = null;
    this.styleReady = false;
    this.container?.classList.remove('park-map--space');
    this.container = null;
    this.map?.remove();
    this.map = null;
    this.markerClickCbs.clear();
    this.viewportCbs.clear();
    this.readyCbs.clear();
  }

  setMarkers(markers: MapMarkerData[]): void {
    this.cluster = new Supercluster<ClusterProps>({ radius: 56, maxZoom: 17 });
    this.cluster.load(
      markers.map((m) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [m.longitude, m.latitude] },
        properties: {
          markerId: m.id,
          verified: m.verified,
          favorite: m.favorite,
          sports: m.sports.length ? m.sports : [{ iconHtml: '', color: '#64748b' }],
        },
      }))
    );
    this.renderClusters();
  }

  private renderClusters(): void {
    if (!this.map || !this.cluster) return;
    const bounds = this.map.getBounds();
    const zoom = Math.round(this.map.getZoom());
    // Bbox leggermente allargato (i marker non "poppano" ai bordi) ma
    // sempre nei limiti validi per Supercluster.
    const pad = 0.2;
    const clusters = this.cluster.getClusters(
      [
        Math.max(-180, bounds.getWest() - pad),
        Math.max(-90, bounds.getSouth() - pad),
        Math.min(180, bounds.getEast() + pad),
        Math.min(90, bounds.getNorth() + pad),
      ],
      zoom
    );
    this.clusterMarkers.forEach((m) => m.remove());
    this.clusterMarkers = [];
    for (const feature of clusters) {
      const [lng, lat] = feature.geometry.coordinates;
      if (feature.properties && 'cluster' in feature.properties && feature.properties.cluster) {
        const count = feature.properties.point_count as number;
        const clusterId = feature.properties.cluster_id as number;
        const el = markerElement(`<div class="park-cluster">${count > 99 ? '99+' : count}</div>`);
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const expansion = this.cluster!.getClusterExpansionZoom(clusterId);
          this.flyOrJump([lng, lat], Math.min(expansion, 18), 400);
        });
        this.clusterMarkers.push(
          new Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(this.map)
        );
      } else {
        const props = feature.properties as ClusterProps;
        const el = markerElement(parkMarkerHtml(props));
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.markerClickCbs.forEach((cb) => cb(props.markerId));
        });
        this.clusterMarkers.push(
          new Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(this.map)
        );
      }
    }
  }

  setUserPosition(lat: number, lng: number, accuracyM?: number): void {
    if (!this.map) return;
    if (!this.userMarker) {
      const el = markerElement('<div class="park-user-dot"></div>');
      el.style.pointerEvents = 'none';
      this.userMarker = new Marker({ element: el, anchor: 'center' })
        .setLngLat([lng, lat])
        .addTo(this.map);
    } else {
      this.userMarker.setLngLat([lng, lat]);
    }
    this.accuracy = accuracyM && accuracyM > 25 ? { lat, lng, radiusM: accuracyM } : null;
    this.applyAccuracyCircle();
  }

  // Cerchio di accuratezza come layer GeoJSON: va (ri)applicato quando
  // lo stile è pronto, perché i layer vivono dentro lo stile.
  private applyAccuracyCircle(): void {
    const map = this.map;
    if (!map || !this.styleReady) return;
    const data = this.accuracy
      ? circleFeature(this.accuracy.lat, this.accuracy.lng, this.accuracy.radiusM)
      : EMPTY_COLLECTION;
    const source = map.getSource('park-accuracy') as GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource('park-accuracy', { type: 'geojson', data });
    map.addLayer({
      id: 'park-accuracy-fill',
      type: 'fill',
      source: 'park-accuracy',
      paint: { 'fill-color': '#2563EB', 'fill-opacity': 0.08 },
    });
    map.addLayer({
      id: 'park-accuracy-line',
      type: 'line',
      source: 'park-accuracy',
      paint: { 'line-color': '#2563EB', 'line-width': 1 },
    });
  }

  clearUserPosition(): void {
    this.userMarker?.remove();
    this.userMarker = null;
    this.accuracy = null;
    this.applyAccuracyCircle();
  }

  setDraftMarker(lat: number, lng: number): void {
    if (!this.map) return;
    if (!this.draftMarker) {
      const el = markerElement('<div class="park-marker park-marker--draft"></div>');
      el.style.zIndex = '10';
      this.draftMarker = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([lng, lat])
        .addTo(this.map);
    } else {
      this.draftMarker.setLngLat([lng, lat]);
    }
  }

  clearDraftMarker(): void {
    this.draftMarker?.remove();
    this.draftMarker = null;
  }

  setPopup(data: { lat: number; lng: number; element: HTMLElement } | null): void {
    if (!this.map) return;
    // Rimozione dell'eventuale popup precedente senza notificare la close
    // (è un cambio pilotato dalla UI, non una chiusura dell'utente).
    if (this.popup) {
      this.suppressPopupClose = true;
      this.popup.remove();
      this.suppressPopupClose = false;
      this.popup = null;
    }
    if (!data) return;
    const popup = new Popup({
      closeButton: false,
      closeOnClick: true,
      anchor: 'bottom',
      offset: 34,
      maxWidth: '280px',
      className: 'park-popup',
    });
    popup.on('close', () => {
      this.popup = null;
      // Solo la chiusura "vera" (tap sulla mappa) notifica la UI.
      if (!this.suppressPopupClose) this.popupCloseCbs.forEach((cb) => cb());
    });
    popup.setLngLat([data.lng, data.lat]).setDOMContent(data.element).addTo(this.map);
    this.popup = popup;
  }

  onPopupClose(cb: () => void): () => void {
    this.popupCloseCbs.add(cb);
    return () => this.popupCloseCbs.delete(cb);
  }

  onReady(cb: () => void): () => void {
    // Se lo stile è già pronto, notifica subito (sottoscrizione tardiva).
    if (this.styleReady) {
      cb();
      return () => {};
    }
    this.readyCbs.add(cb);
    return () => this.readyCbs.delete(cb);
  }

  setCenter(lat: number, lng: number, zoom?: number): void {
    if (!this.map) return;
    this.cancelIntro();
    this.flyOrJump([lng, lat], zoom ?? this.map.getZoom(), 600);
  }

  private computeViewport(): MapViewport {
    if (!this.map) {
      return {
        centerLat: 0,
        centerLng: 0,
        zoom: 2,
        bbox: { minLat: -90, minLng: -180, maxLat: 90, maxLng: 180 },
      };
    }
    const center = this.map.getCenter();
    const bounds = this.map.getBounds();
    return {
      centerLat: center.lat,
      centerLng: center.lng,
      zoom: this.map.getZoom(),
      bbox: {
        minLat: bounds.getSouth(),
        minLng: bounds.getWest(),
        maxLat: bounds.getNorth(),
        maxLng: bounds.getEast(),
      },
    };
  }

  getViewport(): MapViewport {
    if (this.introActive && this.introViewport) return this.introViewport;
    return this.computeViewport();
  }

  private emitViewport(): void {
    if (!this.map) return;
    const viewport = this.getViewport();
    this.viewportCbs.forEach((cb) => cb(viewport));
  }

  onViewportChange(cb: (viewport: MapViewport) => void): () => void {
    this.viewportCbs.add(cb);
    return () => this.viewportCbs.delete(cb);
  }

  onMarkerClick(cb: (id: string) => void): () => void {
    this.markerClickCbs.add(cb);
    return () => this.markerClickCbs.delete(cb);
  }

  onMapClick(cb: (lat: number, lng: number) => void): () => void {
    const handler = (e: MapMouseEvent) => cb(e.lngLat.lat, e.lngLat.lng);
    this.map?.on('click', handler);
    return () => this.map?.off('click', handler);
  }

  invalidateSize(): void {
    this.map?.resize();
  }
}

// Factory: unico punto in cui si sceglie l'implementazione concreta.
export const createMapProvider = (): MapProvider => new MapLibreMapProvider();
