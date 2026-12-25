/**
 * Compares two ways to tell how much of a text a box cuts off with the truth: the usual reach of
 * a script's letters, and the reach of these letters in their own font. The truth comes from
 * pixels: the same page is drawn without the cut, and the ink outside each box is measured.
 *
 *   pnpm exec tsx scripts/measure-clipping.ts
 */
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { inPage, notoFonts, prepareFontProfile, probe, usedFonts } from '@akshar/capture';
import { SCHEMA_VERSION, type Capture } from '@akshar/capture/schema';
import { INK, LANGUAGES } from '@akshar/script';
import { FontShelf } from '../packages/checkers/src/typeset';
import { root } from './lib';

const TEXTS = 60;
const SCALE = 3;
/** Space between two boxes. The letters of Urdu reach far, so half of it is measured. */
const GAP = 100;
/** A cut that a reader can see, in pixels. */
const VISIBLE = 1;

const folder = await notoFonts(['noto']);
const work = await mkdtemp(join(tmpdir(), 'akshar-measure-'));
const env = await prepareFontProfile('noto', folder, work);
const browser = await chromium.launch({ env: { ...process.env, ...env } as never });
const files = await readdir(folder);
const shelf = new FontShelf(folder, Object.fromEntries(files.map((f) => [f.slice(0, -4), f])));

interface Sample {
  truth: number;
  usual: number;
  measured: number;
}

async function samplesOf(language: (typeof LANGUAGES)[number]): Promise<Sample[]> {
  const file = join(root, `apps/bugbazaar/src/messages/${language.code}.json`);
  const messages = Object.values(JSON.parse(await readFile(file, 'utf8')) as object)
    .filter((text): text is string => typeof text === 'string' && !text.includes('{'))
    .filter((text) => text.length > 3 && text.length < 28)
    .slice(0, TEXTS);
  const boxes = messages.map((text, i) => {
    // Every size with every line height, from far too tight to comfortable.
    const size = 14 + ((i * 7) % 23);
    const lineHeight = 0.9 + ((i * 5) % 11) / 10;
    const css = `font-size:${size}px;line-height:${lineHeight};margin:${GAP}px`;
    return `<p style="${css}">${text}</p>`;
  });
  const page = await browser.newPage({
    viewport: { width: 700, height: 800 },
    deviceScaleFactor: SCALE,
  });
  await page.setContent(`<!doctype html><html lang="${language.code}" dir="${language.direction}">
    <style>body { margin: 0; font-family: 'Noto Sans', sans-serif; background: #fff; color: #000 }
      p { overflow: hidden; white-space: nowrap }</style>${boxes.join('')}</html>`);
  await page.evaluate(() => document.fonts.ready);
  const found = (await page.evaluate(
    inPage(probe, { keyAttribute: null, stableAttributes: [] }),
  )) as ReturnType<typeof probe>;
  const session = await page.context().newCDPSession(page);
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const fonts = await usedFonts(session, found.texts.length);
  const capture: Capture = {
    ...{ schemaVersion: SCHEMA_VERSION, screen: language.code, title: '', lang: language.code },
    ...{ dir: found.dir, width: found.width, height: found.height, fontFaces: [] },
    texts: found.texts.map((text, index) => ({ ...text, fonts: fonts[index]! })),
  };
  await shelf.prepare(capture);

  await page.addStyleTag({ content: 'p { overflow: visible !important }' });
  const { data, info } = await sharp(await page.screenshot({ fullPage: true }))
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  await page.close();
  const inked = (row: number) => {
    const from = Math.round(row) * info.width;
    return data.subarray(from, from + info.width).some((value) => value < 128);
  };
  /** The furthest row with ink within the gap next to a box, in CSS pixels from its edge. */
  const stickingOut = (edge: number, step: 1 | -1) => {
    let out = 0;
    for (let i = 0; i < (GAP * SCALE) / 2; i++) {
      if (inked(edge * SCALE + (step === 1 ? i : -i - 1))) out = (i + 1) / SCALE;
    }
    return out;
  };

  return capture.texts.map((text) => {
    const { clipY, style, ascent } = text;
    const baseline = text.lines[0]!.box.y + ascent;
    const cut = ({ above, below }: { above: number; below: number }) =>
      Math.max(0, clipY!.from - (baseline - above), baseline + below - clipY!.to);
    const { above, below } = INK[language.script];
    return {
      truth: Math.max(stickingOut(clipY!.from, -1), stickingOut(clipY!.to, 1)),
      usual: cut({ above: above * style.fontSize, below: below * style.fontSize }),
      measured: cut(shelf.typeset(text, capture).reach()[0]!),
    };
  });
}

const results = await Promise.all(
  LANGUAGES.map(async (language) => ({ language, samples: await samplesOf(language) })),
);
await browser.close();

const summary = (samples: Sample[], way: 'usual' | 'measured') => {
  const said = samples.filter((sample) => sample[way] > VISIBLE);
  const real = samples.filter((sample) => sample.truth > VISIBLE);
  const right = said.filter((sample) => sample.truth > VISIBLE).length;
  const errors = samples.map((sample) => Math.abs(sample[way] - sample.truth));
  return [
    `${((right / said.length) * 100).toFixed(1)} %`,
    `${((right / real.length) * 100).toFixed(1)} %`,
    `${(errors.reduce((sum, error) => sum + error, 0) / errors.length).toFixed(2)} px`,
    `${Math.max(...errors).toFixed(1)} px`,
  ];
};
const all = results.flatMap(({ samples }) => samples);
const real = all.filter((sample) => sample.truth > VISIBLE).length;
console.log(`${all.length} boxes, ${real} of them cut more than ${VISIBLE} px off\n`);
console.log(
  '| | Precision | Recall | Mean error | Largest error |\n| --- | --: | --: | --: | --: |',
);
console.log(`| Usual reach of the script | ${summary(all, 'usual').join(' | ')} |`);
console.log(`| Reach of these letters | ${summary(all, 'measured').join(' | ')} |\n`);
for (const { language, samples } of results) {
  const [, , mean, max] = summary(samples, 'measured');
  const before = summary(samples, 'usual')[2];
  console.log(`${language.name}: mean error ${before} before, ${mean} now, at most ${max}`);
}
