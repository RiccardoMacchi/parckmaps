import React from 'react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { sportColor, sportIcon, sportLabel } from '@/utils/sports';
import { cn } from '@/utils/cn';
import type { SportType } from '@/types/parks';

// Barra orizzontale di chip per filtrare i luoghi per tipo di sport.
// "Tutti" azzera la selezione; ogni chip è un toggle (selezione multipla).
// L'elenco degli sport è DINAMICO: arriva da chi conosce i dati caricati
// (vedi ParksPage), così si filtra solo per gli sport realmente presenti.
export const SportFilterBar: React.FC<{
  available: SportType[];
  selected: SportType[];
  onChange: (sports: SportType[]) => void;
  className?: string;
}> = ({ available, selected, onChange, className }) => {
  const { t } = useTranslation();

  const toggle = (sport: SportType) => {
    onChange(
      selected.includes(sport)
        ? selected.filter((s) => s !== sport)
        : [...selected, sport]
    );
  };

  // Niente sport da mostrare: la barra si nasconde del tutto.
  if (available.length === 0) return null;

  const chipBase =
    'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition';

  return (
    <div
      className={cn(
        'no-scrollbar flex items-center gap-2 overflow-x-auto',
        className
      )}
    >
      <button
        type="button"
        onClick={() => onChange([])}
        className={cn(
          chipBase,
          selected.length === 0
            ? 'border-brand bg-brand text-white'
            : 'border-slate-200 bg-white/90 text-slate-600 hover:bg-white dark:border-ink-700 dark:bg-ink-800/90 dark:text-slate-200'
        )}
      >
        <Sparkles size={14} />
        {t('parks.allSports')}
      </button>

      {available.map((sport) => {
        const Icon = sportIcon(sport);
        const active = selected.includes(sport);
        return (
          <button
            key={sport}
            type="button"
            onClick={() => toggle(sport)}
            className={cn(
              chipBase,
              active
                ? 'border-brand bg-brand text-white'
                : 'border-slate-200 bg-white/90 text-slate-600 hover:bg-white dark:border-ink-700 dark:bg-ink-800/90 dark:text-slate-200'
            )}
          >
            <Icon size={14} style={active ? undefined : { color: sportColor(sport) }} />
            {sportLabel(sport)}
          </button>
        );
      })}
    </div>
  );
};
