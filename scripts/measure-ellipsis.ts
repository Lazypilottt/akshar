/**
 * Checks how much of a text Akshar believes to be visible before the browser's "…". The browser
 * itself tells the truth: the last character that should be visible is painted green and the rest,
 * which should be hidden, is painted red, without any change to the layout.
 *
 *   pnpm exec tsx scripts/measure-ellipsis.ts [chromium|firefox|webkit]
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { inPage } from '@akshar/capture';
import { graphemes, LANGUAGES, syllables } from '@akshar/script';
import { browser, drawnBy, engine, openPage, shelf } from './bench';
import { root } from './lib';

const TEXTS = 40;
const WIDTHS = [90, 117, 141];
/** Rows this high keep the letters of Urdu apart. */
const ROW = 100;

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

async function measure(language: (typeof LANGUAGES)[number]) {
  const { code } = language;
  const file = join(root, `apps/bugbazaar/src/messages/${code}.json`);
  const texts = Object.values(JSON.parse(await readFile(file, 'utf8')) as Record<string, string>)
    .filter((text) => text.length > 14 && !text.includes('{'))
    .slice(0, TEXTS);
  const rows = texts.flatMap((text) => WIDTHS.map((width) => ({ text, width })));
  const { page, capture } = await openPage(language, {
    width: 200,
    css: `p { font-size: 20px; line-height: ${ROW}px; height: ${ROW}px; text-overflow: ellipsis }
      ::highlight(last) { color: #0f0 }
      ::highlight(hidden) { color: #f00 }`,
    body: rows.map(({ text, width }) => `<p style="width:${width}px">${text}</p>`).join(''),
  });

  /** Where the glyphs of every text start. */
  const starts = capture.texts.map((text) =>
    shelf.typeset(text, capture, drawnBy).pieces.flatMap(({ font, ...piece }) => {
      const glyphs = font?.font.shape(text.text, { ...piece, language: code }) ?? [];
      return glyphs.map((glyph) => glyph.start);
    }),
  );

  /** Paints the parts around the given ends, and says which colours can be seen in every row. */
  const colours = async (ends: number[]) => {
    const parts = ends.map((end, i) => {
      const visible = capture.texts[i]!.text.slice(0, end).trimEnd();
      // Browsers paint a glyph in the colour of its first character.
      const last = graphemes(visible).at(-1)?.start ?? 0;
      return { last: Math.max(0, ...starts[i]!.filter((start) => start <= last)), end };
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
    (text) => shelf.typeset(text, capture, drawnBy).visibleEnd ?? text.text.length,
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

const results = await Promise.all(LANGUAGES.map(measure));
await browser.close();
const sum = (name: 'rows' | 'room' | 'glyphs' | 'inside') =>
  results.reduce((all, result) => all + result[name], 0);
const percent = (n: number) => `${((n / sum('rows')) * 100).toFixed(1)} %`;
console.log(`${sum('rows')} shortened texts in ${engine} ${browser.version()}`);
console.log(`Characters that have room: ${percent(sum('room'))} right`);
console.log(`Glyphs that have room:     ${percent(sum('glyphs'))} right`);
console.log(`The browser stopped inside a syllable ${sum('inside')} times.`);
for (const { code, rows, inside, wrong } of results) {
  console.log(`${code}: ${rows} texts, ${inside} inside, ${wrong.length} wrong`);
  for (const line of wrong.slice(0, 4)) console.log(`    ${line}`);
}
