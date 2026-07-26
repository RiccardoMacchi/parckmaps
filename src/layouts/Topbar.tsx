import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Moon, Sun, Globe, LogOut, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { useUIStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';

export const Topbar: React.FC<{ onMenu: () => void }> = ({ onMenu }) => {
  const { t, language } = useTranslation();
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setLanguage = useUIStore((s) => s.setLanguage);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [showUser, setShowUser] = useState(false);

  const displayName = user?.name ?? 'Utente';

  return (
    <header
      className="no-print sticky top-0 z-20 flex min-h-[64px] items-center gap-3 border-b border-slate-200 bg-slate-50/80 px-4 backdrop-blur-md dark:border-ink-800 dark:bg-ink/80 lg:px-6"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Menu">
        <Menu size={20} />
      </Button>

      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setLanguage(language === 'it' ? 'en' : 'it')}
          aria-label="Language"
          className="relative"
        >
          <Globe size={18} />
          <span className="absolute -bottom-0.5 right-0.5 text-[9px] font-bold uppercase text-brand">
            {language}
          </span>
        </Button>

        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Theme">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </Button>

        {/* Profilo */}
        <div className="relative ml-1">
          <button
            onClick={() => setShowUser((v) => !v)}
            className={cn(
              'flex items-center gap-2 rounded-full p-1 pr-2 transition hover:bg-slate-100 dark:hover:bg-ink-700'
            )}
          >
            <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-sm font-semibold text-white">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <span className="hidden text-sm font-medium sm:block">
              {displayName.split(' ')[0]}
            </span>
            <ChevronDown size={15} className="hidden text-slate-400 sm:block" />
          </button>
          <AnimatePresence>
            {showUser && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowUser(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="card-elevated absolute right-0 z-20 mt-2 w-60 p-2"
                >
                  <div className="border-b border-slate-100 px-3 py-2 dark:border-ink-700">
                    <p className="truncate text-sm font-semibold">{displayName}</p>
                    {user?.email && (
                      <p className="truncate text-xs text-slate-400">{user.email}</p>
                    )}
                  </div>
                  <button
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                    onClick={() => {
                      setShowUser(false);
                      void logout();
                    }}
                  >
                    <LogOut size={16} /> {t('auth.logout')}
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};
