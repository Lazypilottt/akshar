import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';
import { watchFonts } from '../src/fonts';
import { notoFonts } from '../src/noto';

test('keeps a font that several frames of a page ask for', async () => {
  const folder = await notoFonts(['Noto Sans Tamil']);
  const [file] = (await readdir(folder)).filter((name) => name.startsWith('NotoSansTamil'));
  const font = await readFile(join(folder, file!));
  const server = createServer(({ url }, response) => {
    if (url === '/font.ttf') {
      response.writeHead(200, { 'content-type': 'font/ttf', 'cache-control': 'max-age=60' });
      return void response.end(font);
    }
    const frames = url === '/' ? '<iframe src="/a"></iframe><iframe src="/b"></iframe>' : '';
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(`<!doctype html><style>@font-face { font-family: App; src: url(/font.ttf) }
      p { font-family: App }</style><p>வணக்கம்</p>${frames}`);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch();
  try {
    const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const page = await browser.newPage();
    let asked = 0;
    page.on('response', (response) => void (asked += Number(response.url().endsWith('.ttf'))));
    const { files } = watchFonts(page);
    await page.goto(address, { waitUntil: 'networkidle' });
    expect(asked).toBeGreaterThan(1);
    expect((await files.get(`${address}font.ttf`))?.length).toBe(font.length);
  } finally {
    await browser.close();
    server.close();
  }
});
