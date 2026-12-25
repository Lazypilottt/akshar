import { lazyRouteComponent } from '@tanstack/react-router';
import { lazy } from 'react';

/** Everything the first view can do without. */
export const FindingsView = lazyRouteComponent(
  () => import('../findings/FindingsView'),
  'FindingsView',
);
export const CompareView = lazyRouteComponent(
  () => import('../compare/CompareView'),
  'CompareView',
);
export const Inspector = lazyRouteComponent(() => import('../inspector/Inspector'), 'Inspector');

const loadMicroscope = () => import('../microscope/Microscope');
export const Microscope = lazy(async () => ({ default: (await loadMicroscope()).Microscope }));

const loadPalette = () => import('../ui/CommandPalette');
export const CommandPalette = lazy(async () => ({
  default: (await loadPalette()).CommandPalette,
}));
const loadSheet = () => import('./ShortcutsSheet');
export const ShortcutsSheet = lazy(async () => ({ default: (await loadSheet()).ShortcutsSheet }));

/** Loads the rest while the page is idle, so that the next view opens without a skeleton. */
export function loadRest() {
  const load = () =>
    void Promise.all([
      FindingsView.preload?.(),
      Inspector.preload?.(),
      CompareView.preload?.(),
      loadMicroscope(),
      loadPalette(),
      loadSheet(),
    ]).catch(() => undefined); // Whoever needs it later tries again and shows the error.
  // Safari does not have requestIdleCallback.
  if ('requestIdleCallback' in globalThis) requestIdleCallback(load);
  else setTimeout(load, 1000);
}
