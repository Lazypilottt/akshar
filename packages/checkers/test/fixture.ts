import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll } from 'vitest';
import { inPage, notoFonts, prepareFontProfile, probe } from '@akshar/capture';
import { SCHEMA_VERSION, type Capture, type Screen } from '@akshar/capture/schema';
import { checkScreen, type Problem } from '../src';

const VIEWPORT = { name: 'phone', width: 360, height: 640, scale: 1 };

/** Opens small pages in Chromium with the Noto fonts and runs the checkers on them. */
export function fixtures() {
  let browser: Browser;
  beforeAll(async () => {
    const work = await mkdtemp(join(tmpdir(), 'akshar-fonts-'));
    const env = await prepareFontProfile('noto', await notoFonts(['noto']), work);
    browser = await chromium.launch({ env: { ...process.env, ...env } as Record<string, string> });
  });
  afterAll(() => browser.close());

  async function capture(html: string, lang: string): Promise<Capture> {
    const page = await browser.newPage({ viewport: VIEWPORT });
    await page.setContent(`<!doctype html><html lang="${lang}" dir="${lang === 'ur' ? 'rtl' : 'ltr'}">
      <style>body { margin: 0; font: 20px/1.6 'Noto Sans', sans-serif } p, h1 { margin: 0 }</style>
      ${html}</html>`);
    const options = { keyAttribute: 'data-key', stableAttributes: ['data-key'] };
    const found = (await page.evaluate(inPage(probe, options))) as ReturnType<typeof probe>;
    await page.close();
    return {
      ...{ schemaVersion: SCHEMA_VERSION, screen: lang, title: found.title, lang: found.lang },
      ...{ dir: found.dir, width: found.width, height: found.height, fontFaces: found.fontFaces },
      texts: found.texts.map((text) => ({ ...text, fonts: [] })),
    };
  }

  /** The problems on a page, given the same page in English. */
  return async function check(
    language: string,
    html: string,
    english?: string,
    allowWords: string[] = [],
  ): Promise<Problem[]> {
    const screen: Screen = {
      ...{ id: language, route: 'home', language, viewport: 'phone', engine: 'chromium' },
      ...{ fonts: 'noto', url: '', status: 'ok', width: 360, height: 640, texts: 0 },
    };
    const run = { viewports: [VIEWPORT], allowWords };
    const source = english === undefined ? undefined : await capture(english, 'en');
    return checkScreen(run, screen, await capture(html, language), source);
  };
}

export const brief = (problems: Problem[]) =>
  problems.map(({ message, severity, text }) => [message.id, severity, text.text]);
