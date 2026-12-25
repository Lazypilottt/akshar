import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit, type Browser } from 'playwright';
import { afterAll, beforeAll } from 'vitest';
import {
  charactersOf,
  FONT_PROFILES,
  inPage,
  notoFonts,
  prepareFonts,
  probe,
  usedFonts,
  type FontProfile,
} from '@akshar/capture';
import {
  SCHEMA_VERSION,
  type Capture,
  type Engine,
  type Run,
  type Screen,
} from '@akshar/capture/schema';
import { checkScreen, FontShelf, type Problem, type Wording } from '../src';

const VIEWPORT = { name: 'phone', width: 360, height: 640, scale: 1 };

/** Opens small pages in one browser with a fixed set of fonts and runs the checkers on them. */
export function fixtures(engine: Engine = 'chromium', profile: FontProfile = 'noto') {
  const families = FONT_PROFILES[profile];
  const drawnBy = { engine, fonts: profile };
  let browser: Browser;
  let shelf: FontShelf;
  let work: string;
  beforeAll(async () => {
    work = await mkdtemp(join(tmpdir(), 'akshar-fonts-'));
    const folder = await notoFonts(families);
    const files = await readdir(folder);
    // Fonts of the system come from the cache, and those of a page from a new folder.
    const systemFonts = Object.fromEntries(
      files.map((file) => [file.slice(0, -4), join(folder, file)]),
    );
    const systemCharacters =
      engine === 'chromium' ? {} : { [profile]: await charactersOf(families, folder) };
    shelf = new FontShelf('/', { systemFonts, systemCharacters });
    browser = await { chromium, firefox, webkit }[engine].launch(
      await prepareFonts(families, folder, work),
    );
  });
  afterAll(() => browser.close());

  async function open(html: string, lang: string) {
    const page = await browser.newPage({ viewport: VIEWPORT });
    await page.setContent(`<!doctype html><html lang="${lang}" dir="${lang === 'ur' ? 'rtl' : 'ltr'}">
      <style>body { margin: 0; font: 20px/1.6 'Noto Sans', sans-serif } p, h1 { margin: 0 }</style>
      ${html}</html>`);
    const options = { keyAttribute: 'data-key', stableAttributes: ['data-key'] };
    const found = (await page.evaluate(inPage(probe, options))) as ReturnType<typeof probe>;
    let fonts: Capture['texts'][number]['fonts'][] = [];
    if (engine === 'chromium') {
      const session = await page.context().newCDPSession(page);
      await session.send('DOM.enable');
      await session.send('CSS.enable');
      fonts = await usedFonts(session, found.texts.length);
    }
    const picture = await page.screenshot({ fullPage: true });
    await page.close();
    const fontFaces = await Promise.all(
      found.fontFaces.map(async (face, index) => {
        if (!face.url.startsWith('data:')) return face;
        const file = join(work, `${lang}-${index}.font`);
        await writeFile(file, Buffer.from(await (await fetch(face.url)).arrayBuffer()));
        return { ...face, file };
      }),
    );
    const capture: Capture = {
      ...{ schemaVersion: SCHEMA_VERSION, screen: lang, title: found.title, lang: found.lang },
      ...{ dir: found.dir, width: found.width, height: found.height, fontFaces },
      texts: found.texts.map((text, index) => ({ ...text, fonts: fonts[index] ?? [] })),
    };
    await shelf.prepare(capture);
    return { capture, picture };
  }

  /** The problems on a page, given the same page in English, and what was measured. */
  async function inspect(
    language: string,
    html: string,
    english?: string,
    allowWords: string[] = [],
    wording?: Wording,
    mode: Run['mode'] = 'translations',
  ) {
    const screen: Screen = {
      ...{ id: language, route: 'home', language, viewport: 'phone' },
      ...{ ...drawnBy, url: '', status: 'ok', width: 360, height: 640, texts: 0 },
    };
    const run = { mode, viewports: [VIEWPORT], allowWords };
    const source = english === undefined ? undefined : (await open(english, 'en')).capture;
    const { capture } = await open(html, language);
    const problems = checkScreen(run, screen, capture, source, shelf, wording);
    return { problems, capture, screen, shelf };
  }
  const check = async (...page: Parameters<typeof inspect>): Promise<Problem[]> =>
    (await inspect(...page)).problems;

  /** The first text of a page as Akshar lays it out, and a picture of the page. */
  async function layout(language: string, html: string) {
    const { capture, picture } = await open(html, language);
    return { layout: shelf.typeset(capture.texts[0]!, capture, drawnBy), picture };
  }
  /** The problems on a page with stress text. */
  const stress = (language: string, html: string, english: string) =>
    check(language, html, english, [], undefined, 'pseudo');
  return Object.assign(check, { inspect, layout, stress });
}

export const brief = (problems: Problem[]) =>
  problems.map(({ message, severity, text }) => [message.id, severity, text.text]);
