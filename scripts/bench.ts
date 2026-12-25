/** What the measuring scripts share: a browser, the Noto fonts, and the text of a page. */
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit, type Page } from 'playwright';
import { FONT_PROFILES, inPage, notoFonts, prepareFonts, probe } from '@akshar/capture';
import { SCHEMA_VERSION, type Capture, type Engine } from '@akshar/capture/schema';
import type { LANGUAGES } from '@akshar/script';
import { FontShelf } from '../packages/checkers/src/typeset';

/** The browser named on the command line. */
export const engine = (process.argv[2] ?? 'chromium') as Engine;
export const drawnBy = { engine, fonts: 'noto' };
const folder = await notoFonts(FONT_PROFILES.noto);
const work = await mkdtemp(join(tmpdir(), 'akshar-measure-'));
export const browser = await { chromium, firefox, webkit }[engine].launch(
  await prepareFonts(FONT_PROFILES.noto, folder, work),
);
export const shelf = new FontShelf(folder, { systemFonts: {}, systemCharacters: {} });

const fileOf = (family: string) => `${family.replaceAll(/["' ]/g, '')}-Regular.ttf`;
const face = async (family: string) => {
  const data = (await readFile(join(folder, fileOf(family)))).toString('base64');
  return `@font-face { font-family: '${family}'; src: url(data:font/ttf;base64,${data}) }`;
};

/**
 * A page with the given rows in one language. Its fonts are web fonts, because only Chromium says
 * which fonts of the system it used.
 */
export async function openPage(
  { code, direction, font }: (typeof LANGUAGES)[number],
  options: { css: string; body: string; width: number; scale?: number },
): Promise<{ page: Page; capture: Capture }> {
  const page = await browser.newPage({
    viewport: { width: options.width, height: 800 },
    deviceScaleFactor: options.scale ?? 1,
  });
  await page.setContent(`<!doctype html><html lang="${code}" dir="${direction}"><style>
    ${await face('Noto Sans')} ${await face(font)}
    body { margin: 0; font-family: 'Noto Sans', '${font}'; background: #fff; color: #000 }
    p { margin: 0; white-space: nowrap; overflow: hidden }
    ${options.css}</style>${options.body}`);
  await page.evaluate(() => document.fonts.ready);
  const settings = { keyAttribute: null, stableAttributes: [] };
  const found = (await page.evaluate(inPage(probe, settings))) as ReturnType<typeof probe>;
  const capture: Capture = {
    ...{ schemaVersion: SCHEMA_VERSION, screen: code, title: '', lang: code, dir: direction },
    ...{ width: found.width, height: found.height },
    fontFaces: found.fontFaces.map((item) => ({
      ...{ ...item, url: 'data:', file: fileOf(item.family) },
    })),
    texts: found.texts.map((text) => ({ ...text, fonts: [] })),
  };
  await shelf.prepare(capture);
  return { page, capture };
}
