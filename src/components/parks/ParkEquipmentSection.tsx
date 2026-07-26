import React from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { Badge, Card } from '@/components/ui/Primitives';
import { useTranslation } from '@/hooks/useTranslation';
import { useToastStore } from '@/store/toastStore';
import {
  useAdminAddEquipment,
  useEquipmentSuggestions,
  useIsParkAdmin,
  useReviewEquipmentSuggestion,
  useSuggestEquipment,
} from '@/hooks/useParks';
import { EQUIPMENT_KEY } from '@/utils/parkConstants';
import { EQUIPMENT_TYPES, type EquipmentType } from '@/types/parks';
import { cn } from '@/utils/cn';

// =====================================================================
// Sezione "Attrezzi" della scheda parco.
// - Attrezzi presenti: badge blu.
// - Proposte in attesa: chip ambra; il moderatore le conferma/rifiuta
//   con un click (✓ / ✗).
// - Attrezzi mancanti: chip tratteggiati con "+". Un click: l'utente li
//   propone (pending), il moderatore li aggiunge direttamente.
// =====================================================================

interface ParkEquipmentSectionProps {
  parkId: string;
  equipmentTypes: EquipmentType[];
}

export const ParkEquipmentSection: React.FC<ParkEquipmentSectionProps> = ({
  parkId,
  equipmentTypes,
}) => {
  const { t } = useTranslation();
  const toast = useToastStore((s) => s.push);

  const { data: isAdmin = false } = useIsParkAdmin();
  const { data: suggestions = [] } = useEquipmentSuggestions(parkId);
  const suggest = useSuggestEquipment();
  const review = useReviewEquipmentSuggestion();
  const adminAdd = useAdminAddEquipment();

  const current = new Set(equipmentTypes);
  const pending = suggestions.filter((s) => !current.has(s.equipmentType));
  const pendingTypes = new Set(pending.map((s) => s.equipmentType));
  const missing = EQUIPMENT_TYPES.filter(
    (eq) => !current.has(eq) && !pendingTypes.has(eq)
  );
  const busy = suggest.isPending || review.isPending || adminAdd.isPending;

  const onError = (err: unknown) => {
    toast(err instanceof Error ? err.message : t('parks.loadError'), 'error');
  };

  const onAdd = (equipment: EquipmentType) => {
    if (isAdmin) {
      adminAdd.mutate(
        { parkId, equipment },
        { onSuccess: () => toast(t('parks.equipmentAdded'), 'success'), onError }
      );
    } else {
      suggest.mutate(
        { parkId, equipment },
        { onSuccess: () => toast(t('parks.equipmentSuggested'), 'success'), onError }
      );
    }
  };

  const onReview = (suggestionId: string, approve: boolean) => {
    review.mutate(
      { suggestionId, approve, parkId },
      {
        onSuccess: () =>
          toast(t(approve ? 'parks.equipmentAdded' : 'parks.suggestionRejected'), 'success'),
        onError,
      }
    );
  };

  return (
    <Card>
      <p className="label">{t('parks.equipment')}</p>

      {(equipmentTypes.length > 0 || pending.length > 0) && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {equipmentTypes.map((eq) => (
            <Badge key={eq} color="#2563EB">
              {t(EQUIPMENT_KEY[eq])}
            </Badge>
          ))}
          {pending.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
              title={t('parks.equipmentPending')}
            >
              {t(EQUIPMENT_KEY[s.equipmentType])}
              {isAdmin ? (
                <>
                  <button
                    type="button"
                    className="ml-0.5 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50"
                    onClick={() => onReview(s.id, true)}
                    disabled={busy}
                    aria-label={t('parks.approve')}
                    title={t('parks.approve')}
                  >
                    <Check size={11} />
                  </button>
                  <button
                    type="button"
                    className="grid h-4 w-4 place-items-center rounded-full bg-rose-500 text-white hover:bg-rose-600 disabled:opacity-50"
                    onClick={() => onReview(s.id, false)}
                    disabled={busy}
                    aria-label={t('parks.reject')}
                    title={t('parks.reject')}
                  >
                    <X size={11} />
                  </button>
                </>
              ) : (
                <Loader2 size={11} className="opacity-60" />
              )}
            </span>
          ))}
        </div>
      )}

      {missing.length > 0 && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((eq) => (
              <button
                key={eq}
                type="button"
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-xs text-slate-500 transition hover:border-brand hover:text-brand dark:border-ink-600 dark:text-slate-400 dark:hover:border-brand dark:hover:text-brand',
                  busy && 'pointer-events-none opacity-50'
                )}
                onClick={() => onAdd(eq)}
                disabled={busy}
              >
                <Plus size={11} />
                {t(EQUIPMENT_KEY[eq])}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {t(isAdmin ? 'parks.adminAddEquipmentHint' : 'parks.suggestEquipmentHint')}
          </p>
        </>
      )}
    </Card>
  );
};
