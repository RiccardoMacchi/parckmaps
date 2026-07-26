import { useEffect } from 'react';
import { useUIStore } from '@/store/uiStore';

// Applica la classe del tema all'elemento <html> e tiene sincronizzato il color-scheme.
export function useTheme() {
  const theme = useUIStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);
  return theme;
}
