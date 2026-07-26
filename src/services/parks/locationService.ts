// =====================================================================
// LocationService — accesso alla geolocalizzazione del dispositivo.
// Privacy: la posizione NON viene mai persistita né inviata a servizi
// esterni; vive solo in memoria per centrare la mappa, ordinare i
// risultati e (su richiesta esplicita) posizionare un nuovo parco.
// =====================================================================

export interface UserPosition {
  latitude: number;
  longitude: number;
  accuracyM?: number;
}

export type LocationErrorCode =
  | 'unsupported' // browser senza Geolocation API
  | 'permission_denied' // permesso negato dall'utente
  | 'unavailable' // GPS disattivato / posizione non determinabile
  | 'timeout';

export class LocationError extends Error {
  code: LocationErrorCode;
  constructor(code: LocationErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'LocationError';
  }
}

export interface LocationService {
  getCurrentPosition(): Promise<UserPosition>;
}

export class BrowserLocationService implements LocationService {
  getCurrentPosition(): Promise<UserPosition> {
    return new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new LocationError('unsupported', 'Geolocalizzazione non supportata'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyM: pos.coords.accuracy,
          }),
        (err) => {
          const code: LocationErrorCode =
            err.code === err.PERMISSION_DENIED
              ? 'permission_denied'
              : err.code === err.TIMEOUT
                ? 'timeout'
                : 'unavailable';
          reject(new LocationError(code, err.message));
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
      );
    });
  }
}

export const locationService: LocationService = new BrowserLocationService();
