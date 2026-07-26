import React from 'react';
import { NavLink } from 'react-router-dom';
import { MapPin, Settings } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';
import type { TranslationKey } from '@/context/i18n';

interface Tab {
  to: string;
  key: TranslationKey;
  icon: React.ReactNode;
}

// Destinazioni principali per l'uso quotidiano su mobile.
const tabs: Tab[] = [
  { to: '/parks', key: 'nav.parks', icon: <MapPin size={22} /> },
  { to: '/settings', key: 'nav.settings', icon: <Settings size={22} /> },
];

export const BottomNav: React.FC = () => {
  const { t } = useTranslation();

  return (
    <nav
      className="no-print absolute inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 backdrop-blur-md dark:border-ink-800 dark:bg-ink/90 lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-md items-stretch justify-around">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.to === '/'}
            className={({ isActive }) =>
              cn(
                'flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition',
                isActive
                  ? 'text-brand'
                  : 'text-slate-400 active:text-slate-600 dark:active:text-slate-200'
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'grid place-items-center rounded-xl px-3 py-1 transition-colors',
                    isActive && 'bg-brand/10'
                  )}
                >
                  {tab.icon}
                </span>
                <span className="max-w-full truncate">{t(tab.key)}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};
