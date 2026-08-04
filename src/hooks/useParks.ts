import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { parkRepository } from '@/services/parks/parkRepository';
import { bboxCacheKey, NEARBY_RADII_M } from '@/utils/geo';
import type {
  BBox,
  Park,
  ParkDraft,
  ParkFilters,
  ParkReportReason,
} from '@/types/parks';

// =====================================================================
// Hook dati per i parchi, basati su TanStack Query (già usato dall'app):
// cache con scadenza, cancellazione automatica delle richieste obsolete
// (signal), keepPreviousData per evitare flicker durante il pan.
// =====================================================================

// Il filtro sport è client-side: non entra nella chiave di cache del server.
const filtersKey = (f: ParkFilters): string =>
  JSON.stringify([f.accessType ?? '', f.lighting ?? '']);

export function useParksInBBox(bbox: BBox | null, filters: ParkFilters) {
  return useQuery({
    queryKey: ['parks', 'bbox', bbox ? bboxCacheKey(bbox) : 'none', filtersKey(filters)],
    enabled: bbox !== null,
    // Cache breve: i dati parchi cambiano raramente ma non devono restare
    // stantii dopo aggiunte/modifiche (in quel caso si invalida comunque).
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => parkRepository.searchInBBox(bbox as BBox, filters, signal),
  });
}

export interface NearbyResult {
  parks: Park[];
  radiusM: number;
}

// Parchi vicini con estensione progressiva del raggio: se entro il primo
// raggio non c'è nulla, si allarga (10 → 20 → 50 → 100 km).
export function useNearbyParks(
  position: { latitude: number; longitude: number } | null,
  filters: ParkFilters
) {
  return useQuery({
    queryKey: [
      'parks',
      'nearby',
      position ? `${position.latitude.toFixed(4)},${position.longitude.toFixed(4)}` : 'none',
      filtersKey(filters),
    ],
    enabled: position !== null,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<NearbyResult> => {
      const { latitude, longitude } = position as NonNullable<typeof position>;
      let parks: Park[] = [];
      let radiusM: number = NEARBY_RADII_M[0];
      for (const radius of NEARBY_RADII_M) {
        radiusM = radius;
        parks = await parkRepository.searchNearby(latitude, longitude, radius, filters, signal);
        if (parks.length > 0) break;
      }
      return { parks, radiusM };
    },
  });
}

export function usePark(id: string | undefined) {
  return useQuery({
    queryKey: ['parks', 'detail', id],
    enabled: Boolean(id),
    staleTime: 60_000,
    queryFn: () => parkRepository.getPark(id as string),
  });
}

export function useParkPhotos(parkId: string | undefined) {
  return useQuery({
    queryKey: ['parks', 'photos', parkId],
    enabled: Boolean(parkId),
    staleTime: 5 * 60_000,
    queryFn: () => parkRepository.listPhotos(parkId as string),
  });
}

export function useFavoriteParkIds() {
  return useQuery({
    queryKey: ['parks', 'favorites'],
    staleTime: 60_000,
    queryFn: () => parkRepository.listFavoriteIds(),
  });
}

// Luoghi preferiti con dettagli completi (pagina profilo).
export function useFavoriteParks() {
  return useQuery({
    queryKey: ['parks', 'favorites', 'full'],
    staleTime: 60_000,
    queryFn: () => parkRepository.listFavoriteParks(),
  });
}

// Catalogo globale degli sport nel DB, per i filtri (indipendente dal
// viewport). Cambia di rado → cache lunga. Non ritenta: se il backend non è
// pronto, i filtri usano comunque il fallback locale (sport dei luoghi caricati).
export function useSportCatalog(enabled: boolean) {
  return useQuery({
    queryKey: ['parks', 'sportCatalog'],
    enabled,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    queryFn: () => parkRepository.listSportCatalog(),
  });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ parkId, favorite }: { parkId: string; favorite: boolean }) => {
      if (favorite) await parkRepository.addFavorite(parkId);
      else await parkRepository.removeFavorite(parkId);
    },
    // Aggiornamento ottimistico della lista preferiti.
    onMutate: async ({ parkId, favorite }) => {
      await queryClient.cancelQueries({ queryKey: ['parks', 'favorites'] });
      const previous = queryClient.getQueryData<string[]>(['parks', 'favorites']);
      queryClient.setQueryData<string[]>(['parks', 'favorites'], (old = []) =>
        favorite ? [...new Set([...old, parkId])] : old.filter((id) => id !== parkId)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['parks', 'favorites'], context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['parks', 'favorites'] });
    },
  });
}

export function useCreatePark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: ParkDraft) => parkRepository.createPark(draft),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['parks'] });
    },
  });
}

export function useUpdatePark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: Partial<ParkDraft> }) =>
      parkRepository.updatePark(id, draft),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['parks'] });
    },
  });
}

export function useReportPark() {
  return useMutation({
    mutationFn: ({
      parkId,
      reason,
      details,
    }: {
      parkId: string;
      reason: ParkReportReason;
      details?: string;
    }) => parkRepository.createReport(parkId, reason, details),
  });
}

export function useUploadParkPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ parkId, file }: { parkId: string; file: File }) =>
      parkRepository.uploadPhoto(parkId, file),
    onSuccess: (_data, { parkId }) => {
      void queryClient.invalidateQueries({ queryKey: ['parks', 'photos', parkId] });
    },
  });
}
