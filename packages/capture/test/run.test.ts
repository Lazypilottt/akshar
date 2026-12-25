import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { firefox, webkit } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveConfig, type AksharConfig } from '../src/config';
import { captureRun } from '../src/run';
import * as schema from '../src/schema';
import { readRun, readRunMessages } from '../src/store';

const GREETING: Record<string, string> = { en: 'Hello', hi: 'नमस्ते', ur: 'سلام' };
/** Shows a text at the worst moment: a picture of the whole page makes the window taller. */
const LATE = `<div style="height:2000px"></div><script>
  addEventListener('resize', () => document.body.append('Late'), { once: true });
</script>`;
let server: Server;
let folder: string;
let baseURL: string;
const requests: string[] = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    const url = new URL(request.url!, 'http://x');
    requests.push(url.pathname + url.search);
    if (url.pathname === '/missing') return void response.writeHead(404).end();
    const lang = /lang=(\w+)/.exec(request.headers.cookie ?? '')?.[1] ?? 'en';
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(`<!doctype html><html lang="${lang}" dir="${lang === 'ur' ? 'rtl' : 'ltr'}">
      <title>${url.pathname}</title><h1 data-key="greeting">${GREETING[lang]}</h1>
      <p id="clock"></p><button onclick="document.body.append('Menu')">Open</button>
      <script>clock.textContent = new Date().toISOString()</script>
      ${url.pathname === '/late' ? LATE : ''}</html>`);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  folder = await mkdtemp(join(tmpdir(), 'akshar-'));
});
afterAll(async () => {
  server.close();
  await rm(folder, { recursive: true, force: true });
});

const config = (out: string, changes: Partial<AksharConfig> = {}) =>
  resolveConfig(
    {
      baseURL,
      routes: [
        '/',
        {
          path: '/menu',
          states: [{ name: 'Open', steps: (page) => page.getByRole('button').click() }],
        },
      ],
      languages: ['hi', 'ur'],
      switchLanguage: { by: 'cookie', name: 'lang' },
      viewports: [{ name: 'phone', width: 360, height: 640 }],
      keyAttribute: 'data-key',
      now: '2026-12-24T10:00:00+05:30',
      out,
      ...changes,
    } satisfies AksharConfig,
    folder,
  );

async function contents(run: string) {
  const files = await readdir(run, { recursive: true, withFileTypes: true });
  const entries = files
    .filter((file) => file.isFile() && file.name !== 'run.json')
    .map(async (file) => {
      const path = join(file.parentPath, file.name);
      return [path.slice(run.length), (await readFile(path)).toString('base64')] as const;
    });
  return Object.fromEntries((await Promise.all(entries)).toSorted());
}

describe('a run', () => {
  test('with stress text shows every language with the page of the source language', async () => {
    const seen: string[] = [];
    const run = await captureRun(config('stress', { routes: ['/'] }), {
      mode: 'pseudo',
      beforeCapture: async (page, language) => {
        seen.push(`${language}: ${await page.locator('h1').innerText()}`);
        await page.evaluate(() => (document.querySelector('h1')!.textContent = '[ङ्री]'));
      },
    });
    expect(run.mode).toBe('pseudo');
    expect(run.screens.map((screen) => screen.language)).toEqual(['en', 'hi', 'ur']);
    expect(seen.toSorted()).toEqual(['hi: Hello', 'ur: Hello']);
    const texts = await Promise.all(
      run.screens.map(async (screen) => {
        const capture = await readFile(join(folder, 'stress/run', screen.capture!), 'utf8');
        return (JSON.parse(capture) as schema.Capture).texts[0]!.text;
      }),
    );
    expect(texts).toEqual(['Hello', '[ङ्री]', '[ङ्री]']);
  });

  test('captures every route, state and language, and follows the schema', async () => {
    const run = await captureRun(config('first'));
    expect(run.screens.map((screen) => [screen.route, screen.language, screen.status])).toEqual(
      ['home', 'menu', 'menu.open'].flatMap((route) =>
        ['en', 'hi', 'ur'].map((language) => [route, language, 'ok']),
      ),
    );
    expect(await readRun(join(folder, 'first/run'))).toEqual(run);
    for (const screen of run.screens) {
      const file = await readFile(join(folder, 'first/run', screen.capture!), 'utf8');
      const capture = schema.capture.parse(JSON.parse(file));
      expect(capture.lang).toBe(screen.language);
      const [greeting] = capture.texts;
      expect(greeting).toMatchObject({
        text: GREETING[screen.language],
        key: 'greeting',
        selector: '[data-key="greeting"]',
        role: 'heading',
        dir: screen.language === 'ur' ? 'rtl' : 'ltr',
      });
      expect(greeting!.fonts[0]!.source).toBe('system');
      expect(capture.texts.some((text) => text.text === 'Menu')).toBe(screen.route === 'menu.open');
      expect(capture.texts.map((text) => text.text)).toContain('2026-12-24T04:30:00.000Z');
    }
  });

  test('measures what the picture shows, also when it comes late', async () => {
    const run = await captureRun(config('late', { routes: ['/late', '/'], languages: ['hi'] }));
    const texts = async (route: string) => {
      const file = join(folder, `late/run/captures/${route}--hi--phone--chromium--noto.json`);
      const capture = schema.capture.parse(JSON.parse(await readFile(file, 'utf8')));
      return capture.texts.map((text) => text.text);
    };
    expect(run.screens.every((screen) => screen.status === 'ok')).toBe(true);
    expect(await texts('late')).toContain('Late');
    expect(await texts('home')).not.toContain('Late');
  });

  test('keeps a copy of the translations, also of nested ones', async () => {
    await writeFile(join(folder, 'hi.json'), '{"home":{"title":"नमस्ते","tags":["एक","दो"]}}');
    // The app has a longer code for Urdu, and names the file after it.
    await writeFile(join(folder, 'ur-PK.json'), '{"home":{"title":"سلام"}}');
    const notes: string[] = [];
    const settings: Partial<AksharConfig> = {
      ...{ messages: '{language}.json', routes: ['/'] },
      switchLanguage: { by: 'cookie', name: 'lang', values: { ur: 'ur-PK' } },
    };
    const run = await captureRun(config('texts', settings), { onNote: (n) => notes.push(n) });
    expect(run.messages).toEqual({ hi: 'messages/hi.json', ur: 'messages/ur.json' });
    expect(await readRunMessages(join(folder, 'texts/run'), run, 'hi')).toEqual({
      'home.title': 'नमस्ते',
      'home.tags.0': 'एक',
      'home.tags.1': 'दो',
    });
    expect(await readRunMessages(join(folder, 'texts/run'), run, 'ur')).toEqual({
      'home.title': 'سلام',
    });
    expect(notes.filter((note) => note.includes('no translation file'))).toEqual([
      `There is no translation file ${join(folder, 'en.json')}.`,
    ]);
  });

  test('gives the same files for the same input', async () => {
    await captureRun(config('second', { concurrency: 2 }));
    expect(await contents(join(folder, 'second/run'))).toEqual(
      await contents(join(folder, 'first/run')),
    );
  });

  test('continues an unfinished run and captures only what is missing', async () => {
    const path = join(folder, 'second/run/run.json');
    const { finishedAt: _, ...unfinished } = await readRun(join(folder, 'second/run'));
    const missing = unfinished.screens.at(-1)!;
    await rm(join(folder, 'second/run', missing.capture!));
    await writeFile(path, JSON.stringify(unfinished));
    requests.length = 0;
    const notes: string[] = [];
    const run = await captureRun(config('second'), { onNote: (note) => notes.push(note) });
    expect(notes).toEqual(['Continuing an unfinished run: 8 of 9 screens are there.']);
    expect(requests.filter((request) => request.startsWith('/menu'))).toHaveLength(1);
    expect(run.screens.every((screen) => screen.status === 'ok')).toBe(true);
    expect(await contents(join(folder, 'second/run'))).toEqual(
      await contents(join(folder, 'first/run')),
    );
  });

  test('stops when the browser closes, and continues with the next run', async () => {
    const settings = config('closed', { concurrency: 1 });
    let pages = 0;
    const closing = captureRun(settings, {
      beforeCapture: async (page) => {
        // The third screen: English is not changed, so it is not counted.
        if (++pages === 2) await page.context().browser()?.close();
      },
    });
    await expect(closing).rejects.toThrow(/browser closed.* 2 of \d+ screens are saved/);
    const notes: string[] = [];
    const run = await captureRun(settings, { onNote: (note) => notes.push(note) });
    expect(notes.join()).toMatch(/Continuing an unfinished run: 2 of/);
    expect(run.screens.every((screen) => screen.status === 'ok')).toBe(true);
  });

  test('reports a page that fails and captures the others', async () => {
    const run = await captureRun(
      config('failing', { routes: ['/missing', '/'], languages: ['hi'] }),
    );
    expect(run.screens.map((screen) => screen.status)).toEqual(['failed', 'failed', 'ok', 'ok']);
    expect(run.screens[0]!.error).toContain('/missing answered 404');
  });

  test('keeps the last run as "previous", and never touches a folder that holds other things', async () => {
    await captureRun(config('failing', { routes: ['/'], languages: ['hi'] }));
    expect((await readRun(join(folder, 'failing/previous'))).screens).toHaveLength(4);
    expect((await readRun(join(folder, 'failing/run'))).screens).toHaveLength(2);
    const other = await mkdtemp(join(folder, 'other-'));
    await mkdir(join(other, 'run'));
    await writeFile(join(other, 'run/thesis.txt'), 'mine');
    await expect(captureRun(config(other))).rejects.toThrow('is not empty and holds no run');
  });

  test('a start that fails leaves the folder as it was', async () => {
    await writeFile(join(folder, 'broken-hi.json'), '{ "greeting": ');
    const broken = (out: string) =>
      captureRun(config(out, { languages: ['hi'], messages: 'broken-{language}.json' }));
    await expect(broken('failing')).rejects.toThrow('broken-hi.json');
    expect((await readRun(join(folder, 'failing/run'))).screens).toHaveLength(2);
    await expect(broken('never-started')).rejects.toThrow('broken-hi.json');
    expect(existsSync(join(folder, 'never-started/run'))).toBe(false);
  });

  test('refuses a run from an unknown version with a clear message', async () => {
    const path = join(folder, 'failing/run/run.json');
    const run = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
    await writeFile(path, JSON.stringify({ ...run, schemaVersion: '2.0' }));
    await expect(readRun(join(folder, 'failing/run'))).rejects.toThrow(
      'This file was made by a different version of Akshar.',
    );
  });

  test('stops the server it started, even one that does not want to stop', async () => {
    const script = `process.on('SIGTERM', () => {}); require('http').createServer((q, r) => r
      .setHeader('content-type', 'text/html').end('<h1>x</h1>')).listen(4899)`;
    await writeFile(join(folder, 'stubborn.cjs'), script);
    const stubborn = config('stubborn', {
      baseURL: 'http://127.0.0.1:4899',
      routes: ['/'],
      server: { command: 'node stubborn.cjs' },
    });
    expect((await captureRun(stubborn)).screens).toHaveLength(3);
    await expect(fetch('http://127.0.0.1:4899')).rejects.toThrow();
  });

  test('says what to do when the app does not run', async () => {
    const closed = config('closed', { baseURL: 'http://127.0.0.1:9' });
    await expect(captureRun(closed)).rejects.toThrow(
      'Start the app, or set "server" in the config.',
    );
    const broken = config('closed', {
      baseURL: 'http://127.0.0.1:9',
      server: { command: 'exit 3' },
    });
    await expect(captureRun(broken)).rejects.toThrow('"exit 3" stopped with code 3');
  });
});

const others = [firefox, webkit].every((browser) => existsSync(browser.executablePath()));
test.skipIf(!others && !process.env['CI'])(
  'captures the same screens in every browser',
  async () => {
    const out = join(folder, 'browsers');
    const engines = ['chromium', 'firefox', 'webkit'] as const;
    // The browsers start at the same time and share the fonts.
    const settings = config(out, { engines: [...engines], fontProfiles: ['noto'], routes: ['/'] });
    await captureRun(settings);
    const run = await readRun(join(out, 'run'));
    expect(run.screens.map(({ language, engine, status }) => [language, engine, status])).toEqual(
      expect.arrayContaining(
        engines.flatMap((engine) => [
          ['en', engine, 'ok'],
          ['hi', engine, 'ok'],
          ['ur', engine, 'ok'],
        ]),
      ),
    );
    expect(run.engines.map(({ name }) => name)).toEqual(engines);
  },
);
