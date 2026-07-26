import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ParkFilters } from '@/types/parks';
import { EMPTY_PARK_FILTERS } from '@/types/parks';
import { DEFAULT_MAP_CENTER } from '@/utils/parkConstants';

// =====================================================================
// Stato UI della sezione Parchi. Privacy: si persiste solo l'ULTIMA
// AREA DELLA MAPPA (centro/zoom della vista), mai la posizione GPS
// dell'utente, che resta in memoria volatile.
// =====================================================================

export type ParksViewMode = 'map' | 'list';

interface ParkUIState {
  // Ultima area visualizzata: usata come default quando il permesso di
  // localizzazione è negato o non ancora richiesto.
  mapCenter: { lat: number; lng: number; zoom: number };
  viewMode: ParksViewMode;
  filters: ParkFilters;
  setMapCenter: (lat: number, lng: number, zoom: number) => void;
  setViewMode: (mode: ParksViewMode) => void;
  setFilters: (filters: ParkFilters) => void;
  resetFilters: () => void;
}

export const useParkStore = create<ParkUIState>()(
  persist(
    (set) => ({
      mapCenter: DEFAULT_MAP_CENTER,
      viewMode: 'map',
      filters: EMPTY_PARK_FILTERS,
      setMapCenter: (lat, lng, zoom) => set({ mapCenter: { lat, lng, zoom } }),
      setViewMode: (viewMode) => set({ viewMode }),
      setFilters: (filters) => set({ filters }),
      resetFilters: () => set({ filters: EMPTY_PARK_FILTERS }),
    }),
    {
      name: 'parkmaps-parks-ui',
      // La posizione utente non entra mai qui: solo area mappa e filtri.
      partialize: (s) => ({
        mapCenter: s.mapCenter,
        viewMode: s.viewMode,
        filters: s.filters,
      }),
      // Difesa contro filtri persistiti con una forma precedente (senza il
      // campo sports/equipment): si normalizzano sempre gli array richiesti.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ParkUIState>;
        return {
          ...current,
          ...p,
          filters: {
            ...EMPTY_PARK_FILTERS,
            ...(p.filters ?? {}),
            sports: p.filters?.sports ?? [],
            equipment: p.filters?.equipment ?? [],
          },
        };
      },
    }
  )
);
