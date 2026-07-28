import React from 'react';
import { Badge } from '@/components/ui/Primitives';
import { useTranslation } from '@/hooks/useTranslation';
import {
  SPORT_ICON,
  SPORT_KEY,
  VERIFICATION_COLOR,
  VERIFICATION_KEY,
} from '@/utils/parkConstants';
import type { ParkVerificationStatus, SportType } from '@/types/parks';

// Badge di stato di verifica del luogo.
export const VerificationBadge: React.FC<{ status: ParkVerificationStatus }> = ({
  status,
}) => {
  const { t } = useTranslation();
  return <Badge color={VERIFICATION_COLOR[status]}>{t(VERIFICATION_KEY[status])}</Badge>;
};

// Chips degli sport praticabili, con icona (dimensione principale del luogo).
export const SportChips: React.FC<{
  sports: SportType[];
  max?: number;
}> = ({ sports, max }) => {
  const { t } = useTranslation();
  if (sports.length === 0) return null;
  const shown = max ? sports.slice(0, max) : sports;
  const hidden = sports.length - shown.length;
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((sport) => {
        const Icon = SPORT_ICON[sport];
        return (
          <Badge key={sport} className="gap-1 bg-brand/10 text-brand dark:bg-brand/15">
            <Icon size={12} />
            {t(SPORT_KEY[sport])}
          </Badge>
        );
      })}
      {hidden > 0 && <Badge>+{hidden}</Badge>}
    </div>
  );
};
