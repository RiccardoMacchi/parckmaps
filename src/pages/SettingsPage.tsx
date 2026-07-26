import React from 'react';
import { Sun, Moon, Languages, Keyboard, Info, MapPin, Cloud, HardDrive } from 'lucide-react';
import { Card, Badge } from '@/components/ui/Primitives';
import { PageHeader, PageTransition } from '@/components/ui/PageHeader';
import { isSupabaseEnabled } from '@/services/supabase';
import { useUIStore } from '@/store/uiStore';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';
import type { Language } from '@/types';

const shortcuts: Array<{ keys: string; it: string; en: string }> = [
  { keys: 'G P', it: 'Vai alla mappa', en: 'Go to the map' },
  { keys: 'G S', it: 'Vai a Impostazioni', en: 'Go to Settings' },
  { keys: 'T', it: 'Cambia tema', en: 'Toggle theme' },
];

export const SettingsPage: React.FC = () => {
  const { t, language } = useTranslation();
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const setLanguage = useUIStore((s) => s.setLanguage);

  return (
    <PageTransition>
      <PageHeader title={t('nav.settings')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Aspetto */}
        <Card>
          <h3 className="mb-4 font-display font-semibold">{t('settings.appearance')}</h3>

          <p className="label">{t('settings.theme')}</p>
          <div className="mb-5 grid grid-cols-2 gap-2">
            <button
              onClick={() => setTheme('light')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition',
                theme === 'light'
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-ink-600 dark:hover:bg-ink-700'
              )}
            >
              <Sun size={16} /> {t('settings.light')}
            </button>
            <button
              onClick={() => setTheme('dark')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition',
                theme === 'dark'
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-ink-600 dark:hover:bg-ink-700'
              )}
            >
              <Moon size={16} /> {t('settings.dark')}
            </button>
          </div>

          <p className="label">{t('settings.language')}</p>
          <div className="grid grid-cols-2 gap-2">
            {(['it', 'en'] as Language[]).map((lng) => (
              <button
                key={lng}
                onClick={() => setLanguage(lng)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition',
                  language === lng
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-ink-600 dark:hover:bg-ink-700'
                )}
              >
                <Languages size={16} /> {lng === 'it' ? 'Italiano' : 'English'}
              </button>
            ))}
          </div>
        </Card>

        {/* Scorciatoie */}
        <Card>
          <h3 className="mb-4 flex items-center gap-2 font-display font-semibold">
            <Keyboard size={18} /> {t('settings.shortcuts')}
          </h3>
          <div className="space-y-1.5">
            {shortcuts.map((s) => (
              <div
                key={s.keys}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm"
              >
                <span className="text-slate-600 dark:text-slate-300">
                  {language === 'it' ? s.it : s.en}
                </span>
                <kbd className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-500 dark:border-ink-600 dark:bg-ink-900/50">
                  {s.keys}
                </kbd>
              </div>
            ))}
          </div>
        </Card>

        {/* About */}
        <Card>
          <h3 className="mb-4 flex items-center gap-2 font-display font-semibold">
            <Info size={18} /> {t('settings.about')}
          </h3>
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-brand to-accent text-white">
              <MapPin size={22} />
            </div>
            <div>
              <p className="font-display text-lg font-bold">
                Park<span className="text-brand">Maps</span>
              </p>
              <p className="text-xs text-slate-400">v1.0.0 · PWA</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            {language === 'it'
              ? 'Mappa community dei luoghi dove fare sport: trova, aggiungi e verifica aree attrezzate. Costruita con React, TypeScript, Vite, Tailwind, Zustand e MapLibre.'
              : 'Community map of places to do sport: find, add and verify workout spots. Built with React, TypeScript, Vite, Tailwind, Zustand and MapLibre.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {['React', 'TypeScript', 'Vite', 'Tailwind', 'Zustand', 'MapLibre', 'Supabase'].map(
              (tech) => (
                <Badge key={tech}>{tech}</Badge>
              )
            )}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <Badge color={isSupabaseEnabled ? '#22C55E' : '#64748B'}>
              {isSupabaseEnabled ? (
                <span className="flex items-center gap-1">
                  <Cloud size={12} /> Supabase
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <HardDrive size={12} /> Local
                </span>
              )}
            </Badge>
            <span className="text-xs text-slate-500">
              {isSupabaseEnabled
                ? language === 'it'
                  ? 'Backend Supabase configurato.'
                  : 'Supabase backend configured.'
                : language === 'it'
                ? 'Configura le variabili VITE_SUPABASE_* per abilitare il backend.'
                : 'Set the VITE_SUPABASE_* env vars to enable the backend.'}
            </span>
          </div>
        </Card>
      </div>
    </PageTransition>
  );
};
