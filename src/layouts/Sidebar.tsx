import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Settings, ChevronLeft, MapPin } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';
import type { TranslationKey } from '@/context/i18n';

interface NavItem {
  to: string;
  key: TranslationKey;
  icon: React.ReactNode;
}

const items: NavItem[] = [
  { to: '/parks', key: 'nav.parks', icon: <MapPin size={20} /> },
  { to: '/settings', key: 'nav.settings', icon: <Settings size={20} /> },
];

export const Sidebar: React.FC<{ mobileOpen: boolean; onNavigate: () => void }> = ({
  mobileOpen,
  onNavigate,
}) => {
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggle = useUIStore((s) => s.toggleSidebar);
  const { t } = useTranslation();

  return (
    <>
      {/* Overlay mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-ink/50 backdrop-blur-sm lg:hidden"
          onClick={onNavigate}
        />
      )}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-[width,transform] duration-300 dark:border-ink-800 dark:bg-ink-800/40',
          collapsed ? 'w-[76px]' : 'w-64',
          'lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {/* Logo */}
        <div className="flex h-16 items-center gap-3 px-5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-accent text-white">
            <MapPin size={18} />
          </div>
          {!collapsed && (
            <span className="font-display text-lg font-bold tracking-tight">
              Park<span className="text-brand">Maps</span>
            </span>
          )}
        </div>

        {/* Navigazione */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  isActive
                    ? 'bg-brand/10 text-brand'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ink-700'
                )
              }
              title={collapsed ? t(item.key) : undefined}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="active-pill"
                      className="absolute left-0 h-6 w-1 rounded-r-full bg-brand"
                    />
                  )}
                  <span className="shrink-0">{item.icon}</span>
                  {!collapsed && <span className="truncate">{t(item.key)}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Collapse (solo desktop) */}
        <button
          onClick={toggle}
          className="hidden h-12 items-center gap-3 border-t border-slate-200 px-5 text-sm text-slate-500 transition hover:bg-slate-100 dark:border-ink-800 dark:hover:bg-ink-700 lg:flex"
        >
          <ChevronLeft
            size={18}
            className={cn('transition-transform', collapsed && 'rotate-180')}
          />
          {!collapsed && <span>Comprimi</span>}
        </button>
      </aside>
    </>
  );
};
