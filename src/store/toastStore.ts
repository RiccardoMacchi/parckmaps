import { create } from 'zustand';
import type { Toast, ToastVariant } from '@/types';
import { uid } from '@/utils/cn';

interface ToastState {
  toasts: Toast[];
  push: (message: string, variant?: ToastVariant) => void;
  remove: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (message, variant = 'success') => {
    const id = uid();
    set((s) => ({ toasts: [...s.toasts, { id, message, variant }] }));
    // Rimozione automatica dopo 3.2s.
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3200);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
