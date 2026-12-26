import { chromium, firefox, webkit, type Browser, type LaunchOptions } from 'playwright';
import type { Engine } from './schema';

const ENGINES = { chromium, firefox, webkit };

/**
 * Without a window, Chromium moves the parts of letters to whole pixels, unless it is told not to.
 * That changes how wide a text is, and it is not done on phones and other sharp screens. The other
 * two switches keep coloured edges and the colours of the screen out of the pictures.
 */
export const CHROMIUM_ARGS = [
  ...['--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb'],
];

/** Starts a browser that draws text in the same way on every computer. */
export const openBrowser = (engine: Engine, options: LaunchOptions = {}): Promise<Browser> =>
  ENGINES[engine].launch(engine === 'chromium' ? { ...options, args: CHROMIUM_ARGS } : options);
