import { useCallback, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'akshar.theme';
const media = () => matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function stored(): Theme | undefined {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : undefined;
  } catch {
    return undefined; // Storage can be blocked, for example inside some CI artifact viewers.
  }
}

const current = (): Theme => stored() ?? (media().matches ? 'dark' : 'light');

/** Applies the saved theme. Without one, the page follows the system setting. */
export function applyTheme(): void {
  const theme = stored();
  if (theme) document.documentElement.dataset['theme'] = theme;
}

export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(
    (notify) => {
      const query = media();
      listeners.add(notify);
      query.addEventListener('change', notify);
      return () => {
        listeners.delete(notify);
        query.removeEventListener('change', notify);
      };
    },
    current,
    () => 'light' as const,
  );
  const toggle = useCallback(() => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset['theme'] = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The choice then lasts until the page closes.
    }
    listeners.forEach((notify) => notify());
  }, []);
  return [theme, toggle];
}
