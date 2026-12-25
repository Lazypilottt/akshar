import { useT } from '../i18n';
import { useToast } from './Toast';

/** Copies a text and says so. */
export function useCopy() {
  const t = useT();
  const toast = useToast();
  return async (text: string, copied: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(copied);
    } catch {
      toast(t('copy.failed'));
    }
  };
}
