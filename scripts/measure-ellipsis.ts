/**
 * Checks how much of a text Akshar believes to be visible before the browser's "…". Chromium
 * itself tells the truth: the last character that should be visible is painted green and the rest,
 * which should be hidden, is painted red, without any change to the layout.
 *
 *   pnpm exec tsx scripts/measure-ellipsis.ts
 */
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { inPage, notoFonts, prepareFontProfile, probe, usedFonts } from '@akshar/capture';
import { SCHEMA_VERSION, type Capture } from '@akshar/capture/schema';
import { graphemes, LANGUAGES, syllables } from '@akshar/script';
import { FontShelf } from '../packages/checkers/src/typeset';
import { root } from './lib';

const TEXTS = 40;
const WIDTHS = [90, 117, 141];
/** Rows this high keep the letters of Urdu apart. */
const ROW = 100;

const folder = await notoFonts(['noto']);
const work = await mkdtemp(join(tmpdir(), 'akshar-measure-'));
const env = await prepareFontProfile('noto', folder, work);
const browser = await chromium.launch({ env: { ...process.env, ...env } as never });
const files = await readdir(folder);
const shelf = new FontShelf(folder, Object.fromEntries(files.map((f) => [f.slice(0, -4), f])));

/** Runs in the page: paints the last character before each end, and the rest after it. */
function paint(parts: { last: number; end: number }[]) {
  const texts = Array.from(document.querySelectorAll('p'), (row) => row.firstChild as Text);
  const range = (text: Text, from: number, to: number) => {
    const part = document.createRange();
    part.setStart(text, from);
    part.setEnd(text, to);
    return part;
  };
  const last = texts.map((text, i) => range(text, parts[i]!.last, parts[i]!.end));
  const hidden = texts.map((text, i) => range(text, parts[i]!.end, text.data.length));
  CSS.highlights.set('last', new Highlight(...last));
  CSS.highlights.set('hidden', new Highlight(...hidden));
}

async function measure({ code, direction }: (typeof LANGUAGES)[number]) {
  const file = join(root, `apps/bugbazaar/src/messages/${code}.json`);
  const texts = Object.values(JSON.parse(await readFile(file, 'utf8')) as Record<string, string>)
    .filter((text) => text.length > 14 && !text.includes('{'))
    .slice(0, TEXTS);
  const rows = texts.flatMap((text) => WIDTHS.map((width) => ({ text, width })));
  const page = await browser.newPage({ viewport: { width: 200, height: 600 } });
  await page.setContent(`<!doctype html><html lang="${code}" dir="${direction}"><style>
    body { margin: 0; font: 20px/${ROW}px 'Noto Sans', sans-serif; color: #000 }
    p { margin: 0; height: ${ROW}px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
    ::highlight(last) { color: #0f0 }
    ::highlight(hidden) { color: #f00 }</style>
    ${rows.map(({ text, width }) => `<p style="width:${width}px">${text}</p>`).join('')}`);
  await page.evaluate(() => document.fonts.ready);
  const options = { keyAttribute: null, stableAttributes: [] };
  const found = (await page.evaluate(inPage(probe, options))) as ReturnType<typeof probe>;
  const session = await page.context().newCDPSession(page);
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const fonts = await usedFonts(session, found.texts.length);
  const capture: Capture = {
    ...{ schemaVersion: SCHEMA_VERSION, screen: code, title: '', lang: code, dir: direction },
    ...{ width: found.width, height: found.height, fontFaces: found.fontFaces },
    texts: found.texts.map((text, index) => ({ ...text, fonts: fonts[index]! })),
  };
  await shelf.prepare(capture);

  /** Paints the parts around the given ends, and says which colours can be seen in every row. */
  const colours = async (ends: number[]) => {
    const parts = ends.map((end, i) => {
      const visible = capture.texts[i]!.text.slice(0, end).trimEnd();
      return { last: graphemes(visible).at(-1)?.start ?? 0, end };
    });
    await page.evaluate(inPage(paint, parts));
    const image = sharp(await page.screenshot({ fullPage: true }))
      .removeAlpha()
      .raw();
    const { data, info } = await image.toBuffer({ resolveWithObject: true });
    return ends.map((_, row) => {
      let [green, red] = [0, 0];
      for (let i = row * ROW * info.width * 3; i < (row + 1) * ROW * info.width * 3; i += 3) {
        if (data[i + 1]! - data[i]! > 60) green++;
        if (data[i]! - data[i + 1]! > 60) red++;
      }
      return { green, red };
    });
  };
  const room = capture.texts.map((text) => text.visibleEnd ?? text.text.length);
  const glyphs = capture.texts.map(
    (text) => shelf.typeset(text, capture).visibleEnd ?? text.text.length,
  );
  const seen = [await colours(room), await colours(glyphs)];
  await page.close();

  const result = { rows: 0, room: 0, glyphs: 0, inside: 0, wrong: [] as string[] };
  capture.texts.forEach(({ text, visibleEnd }, row) => {
    if (visibleEnd === undefined) return;
    const [first, second] = seen.map((list) => list[row]!.green > 0 && list[row]!.red === 0);
    result.rows++;
    if (first) result.room++;
    if (second) result.glyphs++;
    else result.wrong.push(`${text.slice(0, glyphs[row])}| ${JSON.stringify(seen[1]![row])}`);
    if (!syllables(text).some((part) => part.end === glyphs[row])) result.inside++;
  });
  return { code, ...result };
}

const results = await Promise.all(LANGUAGES.filter(({ code }) => code !== 'en').map(measure));
await browser.close();
const sum = (name: 'rows' | 'room' | 'glyphs' | 'inside') =>
  results.reduce((all, result) => all + result[name], 0);
const percent = (n: number) => `${((n / sum('rows')) * 100).toFixed(1)} %`;
console.log(`${sum('rows')} shortened texts`);
console.log(`Characters that have room: ${percent(sum('room'))} right`);
console.log(`Glyphs that have room:     ${percent(sum('glyphs'))} right`);
console.log(`The browser stopped inside a syllable ${sum('inside')} times.`);
for (const { code, rows, inside, wrong } of results) {
  console.log(`${code}: ${rows} texts, ${inside} inside, ${wrong.length} wrong`);
  for (const line of wrong.slice(0, 4)) console.log(`    ${line}`);
}
