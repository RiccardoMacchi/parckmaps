import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { BottomNav } from './BottomNav';
import { useUIStore } from '@/store/uiStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { cn } from '@/utils/cn';

export const AppLayout: React.FC = () => {
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useKeyboardShortcuts();

  // La mappa occupa l'intero schermo, senza la cornice dell'app: i suoi
  // controlli (ricerca, filtri sport, menu) vivono flottanti sulla mappa.
  const fullBleed = location.pathname === '/parks';

  // Lo scroll vive nel <main>: al cambio pagina si riparte dall'alto.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  if (fullBleed) {
    return (
      <div className="app-shell overflow-hidden">
        <Outlet />
      </div>
    );
  }

  return (
    <div className="app-shell flex flex-col overflow-hidden">
      <Sidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col transition-[padding] duration-300',
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'
        )}
      >
        <Topbar onMenu={() => setMobileOpen(true)} />
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 pb-28 pt-6 lg:px-8 lg:pb-8"
        >
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
      <BottomNav />
    </div>
  );
};
