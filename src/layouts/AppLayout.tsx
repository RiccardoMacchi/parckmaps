import React, { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

// L'app è full-screen ovunque, coerente con la home a mappa: nessuna
// sidebar, topbar o bottom nav. La navigazione (mappa ⇄ impostazioni,
// tema, lingua, accesso) vive nei controlli flottanti di ogni pagina.
export const AppLayout: React.FC = () => {
  const location = useLocation();
  const mainRef = useRef<HTMLDivElement>(null);
  useKeyboardShortcuts();

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div ref={mainRef} className="app-shell overflow-hidden">
      <Outlet />
    </div>
  );
};
