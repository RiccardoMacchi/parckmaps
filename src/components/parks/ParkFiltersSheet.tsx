import React from 'react';
import { Modal } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Primitives';
import { useTranslation } from '@/hooks/useTranslation';
import { ACCESS_KEY, EQUIPMENT_KEY, SPORT_ICON, SPORT_KEY } from '@/utils/parkConstants';
import { ACCESS_TYPES, EQUIPMENT_TYPES, SPORT_TYPES } from '@/types/parks';
import { cn } from '@/utils/cn';
import type { EquipmentType, ParkFilters, SportType } from '@/types/parks';

// Sheet dei filtri essenziali: attrezzi, accesso, illuminazione, preferiti.
export const ParkFiltersSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  filters: ParkFilters;
  onChange: (filters: ParkFilters) => void;
  onReset: () => void;
}> = ({ open, onClose, filters, onChange, onReset }) => {
  const { t } = useTranslation();

  const toggleEquipment = (eq: EquipmentType) => {
    const has = filters.equipment.includes(eq);
    onChange({
      ...filters,
      equipment: has
        ? filters.equipment.filter((e) => e !== eq)
        : [...filters.equipment, eq],
    });
  };

  const toggleSport = (sport: SportType) => {
    const has = filters.sports.includes(sport);
    onChange({
      ...filters,
      sports: has
        ? filters.sports.filter((s) => s !== sport)
        : [...filters.sports, sport],
    });
  };

  const chip = (active: boolean) =>
    cn(
      'rounded-xl border px-3 py-2 text-xs font-medium transition',
      active
        ? 'border-brand bg-brand/10 text-brand'
        : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-ink-700 dark:text-slate-300 dark:hover:bg-ink-700'
    );

  return (
    <Modal open={open} onClose={onClose} title={t('parks.filters')}>
      <div className="space-y-5">
        <div>
          <p className="label">{t('parks.sports')}</p>
          <div className="flex flex-wrap gap-2">
            {SPORT_TYPES.map((sport) => {
              const Icon = SPORT_ICON[sport];
              return (
                <button
                  key={sport}
                  type="button"
                  className={cn(chip(filters.sports.includes(sport)), 'inline-flex items-center gap-1.5')}
                  onClick={() => toggleSport(sport)}
                >
                  <Icon size={14} />
                  {t(SPORT_KEY[sport])}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="label">{t('parks.equipment')}</p>
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT_TYPES.map((eq) => (
              <button
                key={eq}
                type="button"
                className={chip(filters.equipment.includes(eq))}
                onClick={() => toggleEquipment(eq)}
              >
                {t(EQUIPMENT_KEY[eq])}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="label">{t('parks.access')}</p>
          <div className="flex flex-wrap gap-2">
            {ACCESS_TYPES.filter((a) => a !== 'unknown').map((access) => (
              <button
                key={access}
                type="button"
                className={chip(filters.accessType === access)}
                onClick={() =>
                  onChange({
                    ...filters,
                    accessType: filters.accessType === access ? undefined : access,
                  })
                }
              >
                {t(ACCESS_KEY[access])}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="label">{t('parks.lighting')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={chip(filters.lighting === true)}
              onClick={() =>
                onChange({
                  ...filters,
                  lighting: filters.lighting === true ? undefined : true,
                })
              }
            >
              {t('parks.lit')}
            </button>
          </div>
        </div>

        <div>
          <button
            type="button"
            className={chip(Boolean(filters.onlyFavorites))}
            onClick={() =>
              onChange({ ...filters, onlyFavorites: !filters.onlyFavorites })
            }
          >
            {t('parks.onlyFavorites')}
          </button>
        </div>

        <div className="flex justify-between gap-2 pt-1">
          <Button variant="ghost" onClick={onReset}>
            {t('parks.clearFilters')}
          </Button>
          <Button onClick={onClose}>{t('common.confirm')}</Button>
        </div>
      </div>
    </Modal>
  );
};

// Numero di filtri attivi, per il badge sul pulsante.
export const activeFilterCount = (filters: ParkFilters): number =>
  filters.sports.length +
  filters.equipment.length +
  (filters.accessType ? 1 : 0) +
  (filters.lighting !== undefined ? 1 : 0) +
  (filters.onlyFavorites ? 1 : 0);
