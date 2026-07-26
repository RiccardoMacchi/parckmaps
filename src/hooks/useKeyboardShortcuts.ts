import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUIStore } from '@/store/uiStore';

// Scorciatoie da tastiera globali (g+tasto per navigare, t per il tema).
export function useKeyboardShortcuts() {
  const navigate = useNavigate();
  const toggleTheme = useUIStore((s) => s.toggleTheme);

  useEffect(() => {
    let lastG = 0;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'g') {
        lastG = Date.now();
        return;
      }
      const chained = Date.now() - lastG < 800;
      if (chained) {
        const map: Record<string, string> = {
          p: '/parks',
          s: '/settings',
        };
        if (map[e.key]) {
          navigate(map[e.key]);
          lastG = 0;
          return;
        }
      }
      if (e.key === 't') toggleTheme();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, toggleTheme]);
}
