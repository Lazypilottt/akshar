import { useSyncExternalStore } from 'react';

/** Smaller pictures say too little on their own, larger ones are for a closer look. */
const SMALLEST = 2;
const LARGEST = 4;

function onResize(listener: () => void) {
  addEventListener('resize', listener);
  return () => removeEventListener('resize', listener);
}

/** The largest zoom level at which all languages stand next to each other in the window. */
export function useFittingZoom(columns: number): number {
  return useSyncExternalStore(onResize, () => {
    const style = getComputedStyle(document.documentElement);
    const pixels = (token: string) =>
      parseFloat(style.getPropertyValue(token)) * parseFloat(style.fontSize);
    const room = document.documentElement.clientWidth - 2 * pixels('--space-4');
    let level = LARGEST;
    const width = () => columns * (pixels(`--thumb-${level}`) + pixels('--space-3'));
    while (level > SMALLEST && width() > room) level--;
    return level;
  });
}
