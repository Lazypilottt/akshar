import { join } from 'node:path';
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserContext,
  type LaunchOptions,
  type Page,
} from 'playwright';
import sharp from 'sharp';
import { configHash, type ResolvedConfig, type Steps } from './config';
import { charactersOf, prepareFonts } from './font-profiles';
import { parseFontFaces, usedFonts, watchFonts } from './fonts';
import { readMessages } from './messages';
import { notoFonts, systemFontFile } from './noto';
import { isLocal, PAUSE_BETWEEN_PAGES, robotsFor } from './politeness';
import { inPage, probe } from './probe';
import {
  SCHEMA_VERSION,
  type Capture,
  type Engine,
  type Route,
  type Run,
  type Screen,
  type Viewport,
} from './schema';
import { startServer } from './server';
import { Store } from './store';

const ENGINES = { chromium, firefox, webkit };
type Profile = ResolvedConfig['fontProfiles'][number];
/** WebP images can be at most 16,383 pixels high. */
const MAX_IMAGE_HEIGHT = 16_000;
const PAGE_TIMEOUT = 30_000;

export interface RunOptions {
  mode?: Run['mode'];
  /** Starts again even if an unfinished run could be continued. */
  fresh?: boolean;
  onProgress?: (progress: { done: number; total: number; screen: Screen }) => void;
  onNote?: (note: string) => void;
  /** Changes the page just before it is measured, but not in the source language. */
  beforeCapture?: (page: Page, language: string) => Promise<void>;
}

interface Job {
  screen: Screen;
  /** The language that the app is asked for. */
  shown: string;
  route: Route;
  steps: Steps | undefined;
  viewport: Viewport;
  profile: Profile;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'home';

interface PlannedRoute extends Route {
  steps?: Steps;
}

async function planRoutes(config: ResolvedConfig): Promise<PlannedRoute[]> {
  const routes: PlannedRoute[] = config.routes.flatMap((item) => {
    const { path, name, states = [] } = typeof item === 'string' ? { path: item } : item;
    const base = { id: slug(path), name: name ?? path, path };
    return [
      base,
      ...states.map((state) => ({
        ...base,
        id: `${base.id}.${slug(state.name)}`,
        name: `${base.name}, ${state.name}`,
        state: state.name,
        steps: state.steps,
      })),
    ];
  });
  if (config.storybook) {
    const base = config.storybook.endsWith('/') ? config.storybook : `${config.storybook}/`;
    const response = await fetch(new URL('index.json', base));
    if (!response.ok) throw new Error(`${base}index.json answered ${response.status}.`);
    const { entries } = (await response.json()) as {
      entries: Record<string, { id: string; title: string; name: string; type: string }>;
    };
    for (const story of Object.values(entries).filter((entry) => entry.type === 'story')) {
      routes.push({
        id: `story-${story.id}`,
        name: `${story.title}, ${story.name}`,
        path: new URL(`iframe.html?id=${story.id}&viewMode=story`, base).href,
      });
    }
  }
  const twice = routes.find((route, index) => routes.findIndex((r) => r.id === route.id) !== index);
  if (twice) throw new Error(`Two routes have the short name "${twice.id}". Change one of them.`);
  return routes;
}

export function addressFor(config: ResolvedConfig, path: string, language: string): string {
  const { switchLanguage: how } = config;
  const value = 'values' in how ? (how.values?.[language] ?? language) : language;
  if (how.by === 'path' && path.startsWith('/')) {
    const template = how.template ?? '/{language}{path}';
    return new URL(
      template.replace('{language}', () => value).replace('{path}', () => path),
      config.baseURL,
    ).href;
  }
  const url = new URL(path, config.baseURL);
  if (how.by === 'query') url.searchParams.set(how.name, value);
  return url.href;
}

/** Captures every route, state, language, viewport, engine and font profile of the config. */
export async function captureRun(config: ResolvedConfig, options: RunOptions = {}): Promise<Run> {
  const mode = options.mode ?? 'translations';
  const note = options.onNote ?? (() => undefined);
  const store = new Store(join(config.out, 'run'));
  const hash = configHash(config, mode);
  const stopServer = await startServer(config);
  const browsers = new Map<string, Promise<Browser>>();
  try {
    const local = isLocal(config.storybook ?? config.baseURL);
    const routes = await planRoutes(config);
    if (!local) {
      const allowed = await robotsFor(config.baseURL);
      const refused = routes.filter((r) => !allowed(new URL(r.path, config.baseURL).pathname));
      if (refused.length > 0) {
        const list = refused.map((route) => route.path).join(', ');
        throw new Error(`robots.txt of this site does not allow: ${list}`);
      }
      note('This site is not on your machine: one page at a time, with a pause between pages.');
    }
    const concurrency = local ? config.concurrency : 1;

    const profiles = config.fontProfiles.map((profile) => profile.name);
    const linux = process.platform === 'linux';
    if (!linux) note('Font profiles work only on Linux. The fonts of this computer are used.');
    const families = config.fontProfiles.flatMap((profile) => profile.fonts);
    const fontFolder = linux ? await notoFonts(families) : '';
    // Once per profile, because several browsers start at the same time.
    const prepared = new Map<string, Promise<LaunchOptions>>();
    const optionsFor = ({ name, fonts }: Profile) => {
      const known =
        prepared.get(name) ??
        prepareFonts(fonts, fontFolder, join(config.out, 'font-profiles', name));
      prepared.set(name, known);
      return known;
    };
    const launch = (engine: Engine, profile: Profile) => {
      const key = `${engine} ${profile.name}`;
      const browser =
        browsers.get(key) ??
        (async () => ENGINES[engine].launch(linux ? await optionsFor(profile) : {}))();
      browsers.set(key, browser);
      return browser;
    };

    // There may be no translations yet, so stress text replaces the source language.
    const shown = (language: string) => (mode === 'pseudo' ? config.sourceLanguage : language);
    const jobs: Job[] = [];
    for (const route of routes) {
      for (const language of [config.sourceLanguage, ...config.languages]) {
        for (const viewport of config.viewports) {
          for (const engine of config.engines) {
            for (const profile of config.fontProfiles) {
              if (profile.viewports && !profile.viewports.includes(viewport.name)) continue;
              const fonts = linux ? profile.name : 'system';
              const id = [route.id, language, viewport.name, engine, fonts].join('--');
              const url = addressFor(config, route.path, shown(language));
              const { steps, ...plain } = route;
              const screen: Screen = {
                id,
                route: route.id,
                language,
                viewport: viewport.name,
                engine,
                fonts,
                url,
                status: 'failed',
                width: 0,
                height: 0,
                texts: 0,
              };
              const job = { screen, route: plain, steps, viewport, profile };
              jobs.push({ ...job, shown: shown(language) });
            }
          }
        }
      }
    }

    // The browsers start and the messages are read before anything is written, so that a browser
    // that is not installed does not leave half a run behind.
    const engines = await Promise.all(
      config.engines.map(async (name) => ({
        name,
        version: (await launch(name, config.fontProfiles[0]!)).version(),
      })),
    );
    const files = mode === 'pseudo' ? {} : await readMessages(config, note);
    const earlier = await store.prepare(hash, options.fresh ?? false);
    const messages: Run['messages'] = {};
    for (const [language, texts] of Object.entries(files)) {
      messages[language] = await store.writeMessages(language, texts);
    }
    const systemCharacters: Run['systemCharacters'] = {};
    if (linux && config.engines.some((engine) => engine !== 'chromium')) {
      for (const { name, fonts } of config.fontProfiles) {
        systemCharacters[name] = await charactersOf(fonts, fontFolder);
      }
    }
    const run: Run = {
      schemaVersion: SCHEMA_VERSION,
      name: config.name ?? new URL(config.baseURL).host,
      mode,
      allowWords: config.allowWords,
      configHash: hash,
      startedAt: earlier?.startedAt ?? new Date().toISOString(),
      baseURL: config.baseURL,
      sourceLanguage: config.sourceLanguage,
      languages: config.languages,
      viewports: config.viewports,
      engines,
      fontProfiles: linux ? profiles : ['system'],
      systemFonts: earlier?.systemFonts ?? {},
      systemCharacters,
      messages,
      routes: routes.map(({ steps: _, ...route }) => route),
      screens: jobs.map((job) => job.screen),
    };

    const finished = new Map(earlier?.screens.map((screen) => [screen.id, screen]));
    let done = 0;
    const waiting: Job[] = [];
    for (const job of jobs) {
      const screen = finished.get(job.screen.id);
      if (screen?.status === 'ok' && (await store.has(screen.capture!))) {
        Object.assign(job.screen, screen);
        done++;
      } else {
        waiting.push(job);
      }
    }
    if (earlier) note(`Continuing an unfinished run: ${done} of ${jobs.length} screens are there.`);

    await store.writeRun(run);
    let saved = Date.now();
    const work = async () => {
      for (let job = waiting.shift(); job; job = waiting.shift()) {
        const browser = await launch(job.screen.engine, job.profile);
        try {
          await captureScreen(browser, job, config, store, run, options, fontFolder);
        } catch {
          // Once more: a slow start or a dropped connection should not cost a screen.
          await captureScreen(browser, job, config, store, run, options, fontFolder).catch(
            (error: unknown) => {
              job.screen.error = String(error).split('\n')[0]!;
            },
          );
          if (job.screen.status === 'failed' && !browser.isConnected()) {
            // Somebody stopped the run, or the browser crashed. The other screens are not to blame.
            waiting.length = 0;
            await store.writeRun(run);
            throw new Error(
              `The browser closed before the run was complete. ${done} of ${jobs.length} screens ` +
                'are saved. Run the same command again to capture the rest.',
            );
          }
        }
        done++;
        options.onProgress?.({ done, total: jobs.length, screen: job.screen });
        if (Date.now() - saved > 2000) {
          saved = Date.now();
          await store.writeRun(run);
        }
        if (!local) await new Promise((next) => setTimeout(next, PAUSE_BETWEEN_PAGES));
      }
    };
    await Promise.all(Array.from({ length: concurrency }, work));
    run.systemFonts = Object.fromEntries(
      Object.entries(run.systemFonts).sort(([a], [b]) => a.localeCompare(b)),
    );
    run.finishedAt = new Date().toISOString();
    await store.writeRun(run);
    return run;
  } finally {
    await Promise.all(
      [...browsers.values()].map((browser) =>
        browser.then(
          (b) => b.close(),
          () => undefined,
        ),
      ),
    );
    await stopServer();
  }
}

/** Waits until fonts are loaded and the page is quiet, for at most `limit` ms. Says if it is. */
async function waitForQuiet(limit: number) {
  const frame = () => new Promise((next) => requestAnimationFrame(next));
  const deadline = performance.now() + limit;
  let changed = performance.now();
  const observer = new MutationObserver(() => (changed = performance.now()));
  observer.observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  do {
    await document.fonts.ready;
    await frame();
    await frame();
  } while (performance.now() - changed < 100 && performance.now() < deadline);
  observer.disconnect();
  return performance.now() - changed >= 100;
}
const settle = (page: Page) => page.evaluate(inPage(waitForQuiet, 5000)) as Promise<boolean>;

/** Notes from now on whether the page changes. */
function watchChanges() {
  const page = window as { __aksharChanged?: () => boolean };
  // For a picture Playwright hides the caret in a field, and adds a style sheet in WebKit.
  const isOurs = ({ type, target, attributeName, addedNodes, removedNodes }: MutationRecord) =>
    type === 'childList'
      ? [...addedNodes, ...removedNodes].every((node) => node instanceof HTMLStyleElement)
      : attributeName === 'style' &&
        (target as Element).matches('input, textarea, [contenteditable]');
  let changed = false;
  const note = (records: MutationRecord[]) => (changed ||= !records.every(isOurs));
  const observer = new MutationObserver(note);
  observer.observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  page.__aksharChanged = () => {
    note(observer.takeRecords());
    observer.disconnect();
    return changed;
  };
}
const hasChanged = (page: Page) =>
  page.evaluate(() => (window as { __aksharChanged?: () => boolean }).__aksharChanged?.() ?? true);
/** How often a screen is measured when it changes each time. */
const MAX_LOOKS = 3;

async function setLanguage(context: BrowserContext, config: ResolvedConfig, language: string) {
  const { switchLanguage: how } = config;
  const value = 'values' in how ? (how.values?.[language] ?? language) : language;
  if (how.by === 'cookie') {
    await context.addCookies([{ name: how.name, value, url: config.baseURL }]);
  } else if (how.by === 'localStorage') {
    await context.addInitScript(
      ([key, text]) => localStorage.setItem(key!, text!),
      [how.key, value],
    );
  }
}

async function captureScreen(
  browser: Browser,
  { screen, shown, steps, viewport }: Job,
  config: ResolvedConfig,
  store: Store,
  run: Run,
  options: RunOptions,
  fontFolder: string,
) {
  const { language } = screen;
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.scale,
    locale: shown.includes('-') ? shown : `${shown}-IN`,
    timezoneId: 'Asia/Kolkata',
    colorScheme: config.colorScheme,
    reducedMotion: 'reduce',
  });
  try {
    context.setDefaultTimeout(PAGE_TIMEOUT);
    if (config.now) await context.clock.setFixedTime(config.now);
    await setLanguage(context, config, shown);
    const page = await context.newPage();
    const loaded = watchFonts(page);
    const response = await page.goto(screen.url, { waitUntil: 'load' });
    if (response && response.status() >= 400) {
      throw new Error(`${screen.url} answered ${response.status()}`);
    }
    if (config.switchLanguage.by === 'steps') await config.switchLanguage.steps(page, shown);
    if (config.ready) await page.locator(config.ready).first().waitFor();
    await settle(page);
    if (steps) {
      await steps(page);
      await settle(page);
    }
    if (options.beforeCapture && language !== config.sourceLanguage) {
      await options.beforeCapture(page, language);
      await settle(page);
    }

    const measure = async () => {
      await page.evaluate(inPage(watchChanges, null));
      return (await page.evaluate(
        inPage(probe, {
          keyAttribute: config.keyAttribute ?? null,
          stableAttributes: config.keyAttribute
            ? [config.keyAttribute, ...config.stableAttributes]
            : config.stableAttributes,
        }),
      )) as ReturnType<typeof probe>;
    };
    const look = async (found: ReturnType<typeof probe>) => {
      let fonts: Capture['texts'][number]['fonts'][] = [];
      if (screen.engine === 'chromium') {
        const session = await context.newCDPSession(page);
        await session.send('DOM.enable');
        await session.send('CSS.enable');
        fonts = await usedFonts(session, found.texts.length);
        await session.detach();
      }
      const html = await page.content();
      const shot = { fullPage: true, animations: 'disabled', scale: 'device' } as const;
      return { found, fonts, html, picture: await page.screenshot(shot) };
    };
    // What the page shows late, such as a dialog whose code had to be loaded, can appear between
    // the measurement and the picture. Then the picture shows texts that were not measured. A page
    // that never stops changing, such as one with a clock, is measured once.
    let seen = await look(await measure());
    for (let looks = 1; looks < MAX_LOOKS && (await hasChanged(page)); looks += 1) {
      if (!(await settle(page))) break;
      const found = await measure();
      if (JSON.stringify(found.texts) === JSON.stringify(seen.found.texts)) break;
      seen = await look(found);
    }
    const { found, fonts, html } = seen;
    const image = sharp(seen.picture);
    const { width, height } = await image.metadata();
    const cropped = height > MAX_IMAGE_HEIGHT;
    if (cropped) image.extract({ left: 0, top: 0, width, height: MAX_IMAGE_HEIGHT });

    const faces = [...found.fontFaces];
    for (const address of found.unreadableSheets) {
      faces.push(...parseFontFaces((await loaded.sheets.get(address)) ?? '', address));
    }
    const fontFaces: Capture['fontFaces'] = [];
    for (const face of faces) {
      const data = face.url.startsWith('data:')
        ? Buffer.from(await (await fetch(face.url)).arrayBuffer())
        : await loaded.files.get(face.url);
      if (data) {
        const url = face.url.startsWith('data:') ? 'data:' : face.url;
        fontFaces.push({ ...face, url, file: await store.writeFont(data) });
      }
    }
    for (const font of fonts.flat()) {
      if (font.source === 'web' || font.postScriptName in run.systemFonts) continue;
      const data = fontFolder ? await systemFontFile(fontFolder, font.postScriptName) : undefined;
      if (data) run.systemFonts[font.postScriptName] = await store.writeFont(data);
    }

    const capture: Capture = {
      schemaVersion: SCHEMA_VERSION,
      screen: screen.id,
      title: found.title,
      lang: found.lang,
      dir: found.dir,
      width: found.width,
      height: found.height,
      fontFaces,
      texts: found.texts.map((text, index) => ({ ...text, fonts: fonts[index] ?? [] })),
    };
    await store.writeScreen(
      screen.id,
      capture,
      await image.webp({ quality: 82, effort: 2 }).toBuffer(),
      html,
    );
    Object.assign(screen, {
      status: 'ok',
      capture: `captures/${screen.id}.json`,
      screenshot: `screenshots/${screen.id}.webp`,
      width: width / viewport.scale,
      height: Math.min(height, MAX_IMAGE_HEIGHT) / viewport.scale,
      ...(cropped && { cropped }),
      texts: capture.texts.length,
    } satisfies Partial<Screen>);
  } finally {
    await context.close();
  }
}
