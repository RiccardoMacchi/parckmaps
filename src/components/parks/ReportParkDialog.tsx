import React, { useState } from 'react';
import { Modal } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Primitives';
import { useTranslation } from '@/hooks/useTranslation';
import { useReportPark } from '@/hooks/useParks';
import { useToastStore } from '@/store/toastStore';
import { REPORT_REASON_KEY } from '@/utils/parkConstants';
import { PARK_REPORT_REASONS } from '@/types/parks';
import { cn } from '@/utils/cn';
import type { ParkReportReason } from '@/types/parks';

// Segnalazione di informazioni errate / parco inesistente.
export const ReportParkDialog: React.FC<{
  parkId: string;
  open: boolean;
  onClose: () => void;
}> = ({ parkId, open, onClose }) => {
  const { t } = useTranslation();
  const toast = useToastStore((s) => s.push);
  const report = useReportPark();
  const [reason, setReason] = useState<ParkReportReason>('wrong_info');
  const [details, setDetails] = useState('');

  const submit = async () => {
    try {
      await report.mutateAsync({ parkId, reason, details: details || undefined });
      toast(t('parks.reportSent'), 'success');
      setDetails('');
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('parks.loadError'), 'error');
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="sm" title={t('parks.report')}>
      <div className="space-y-4">
        <div>
          <p className="label">{t('parks.reportReason')}</p>
          <div className="space-y-1.5">
            {PARK_REPORT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={cn(
                  'block w-full rounded-xl border px-3 py-2.5 text-left text-sm transition',
                  reason === r
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-slate-300 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-700'
                )}
              >
                {t(REPORT_REASON_KEY[r])}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="report-details">
            {t('parks.reportDetails')}
          </label>
          <textarea
            id="report-details"
            className="input min-h-[80px]"
            maxLength={1000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={report.isPending}>
            {t('common.confirm')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
