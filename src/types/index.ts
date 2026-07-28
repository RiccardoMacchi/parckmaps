// =====================================================================
// SportLands — Tipi condivisi dell'applicazione.
// I tipi di dominio dei luoghi sportivi vivono in ./parks.ts.
// =====================================================================

export type Language = 'it' | 'en';
export type Theme = 'light' | 'dark';

// -------------------------------- Toast -----------------------------
export type ToastVariant = 'success' | 'error' | 'info' | 'warning';
export interface Toast {
  id: string;
  message: string;
  variant: ToastVariant;
}
