import { useUIStore } from '@/store/uiStore';
import { translate, type TranslationKey } from '@/context/i18n';

// Hook di traduzione: restituisce la funzione t() basata sulla lingua corrente.
export function useTranslation() {
  const language = useUIStore((s) => s.language);
  const t = (key: TranslationKey): string => translate(language, key);
  return { t, language };
}
