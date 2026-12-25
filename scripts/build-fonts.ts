/**
 * Builds the self-hosted web fonts of the apps from the pinned Noto files:
 * one WOFF2 file per family and weight, plus the matching @font-face rules.
 * Indian-script fonts keep every glyph, because the viewer shows any text a run contains.
 *
 *   pnpm build:fonts            viewer and BugBazaar
 *
 * It also builds the deliberately faulty fonts of BugBazaar's planted bugs.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as hb from 'harfbuzzjs';
import { format, resolveConfig } from 'prettier';
import subsetFont from 'subset-font';
import { LANGUAGES } from '@akshar/script/languages';
import { root } from './lib';

const LATIN = [
  [0x20, 0x7e],
  [0xa0, 0xff],
  [0x131, 0x131],
  [0x152, 0x153],
  [0x2010, 0x2015],
  [0x2018, 0x201e],
  [0x2020, 0x2022],
  [0x2026, 0x2026],
  [0x2030, 0x2030],
  [0x2032, 0x2033],
  [0x2039, 0x203a],
  [0x20ac, 0x20ac],
  [0x20b9, 0x20b9],
  [0x2122, 0x2122],
  [0x2190, 0x2193],
  [0x2212, 0x2212],
  [0x2260, 0x2265],
  [0xd7, 0xd7],
] as const;

/** Characters every Indian script shares: joiners, dandas and the dotted circle. */
const SHARED = 'U+200C-200D, U+25CC, U+0964-0965';

const FAMILIES = [
  { css: 'Noto Sans', file: 'NotoSans', range: undefined },
  {
    css: 'Noto Sans Devanagari',
    file: 'NotoSansDevanagari',
    range: `U+0900-097F, U+1CD0-1CFF, U+A8E0-A8FF, ${SHARED}`,
  },
  { css: 'Noto Sans Bengali', file: 'NotoSansBengali', range: `U+0980-09FF, ${SHARED}` },
  { css: 'Noto Sans Gurmukhi', file: 'NotoSansGurmukhi', range: `U+0A00-0A7F, ${SHARED}` },
  { css: 'Noto Sans Gujarati', file: 'NotoSansGujarati', range: `U+0A80-0AFF, ${SHARED}` },
  { css: 'Noto Sans Oriya', file: 'NotoSansOriya', range: `U+0B00-0B7F, ${SHARED}` },
  { css: 'Noto Sans Tamil', file: 'NotoSansTamil', range: `U+0B80-0BFF, ${SHARED}` },
  { css: 'Noto Sans Telugu', file: 'NotoSansTelugu', range: `U+0C00-0C7F, ${SHARED}` },
  { css: 'Noto Sans Kannada', file: 'NotoSansKannada', range: `U+0C80-0CFF, ${SHARED}` },
  { css: 'Noto Sans Malayalam', file: 'NotoSansMalayalam', range: `U+0D00-0D7F, ${SHARED}` },
  {
    css: 'Noto Nastaliq Urdu',
    file: 'NotoNastaliqUrdu',
    range: 'U+0600-06FF, U+0750-077F, U+200C-200F, U+FB50-FDFF, U+FE70-FEFF',
  },
] as const;

const latinText = LATIN.flatMap(([from, to]) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i)),
).join('');
const latinRange = LATIN.map(([from, to]) =>
  from === to ? `U+${from.toString(16)}` : `U+${from.toString(16)}-${to.toString(16)}`,
).join(', ');

const allCharacters = (data: Uint8Array) =>
  [...new hb.Face(new hb.Blob(data)).collectUnicodes()]
    .map((code) => String.fromCodePoint(code))
    .join('');

const hex = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');

/** Built files are cached by input hash and recipe, so repeat runs are instant. */
async function woff2(file: string, text: string | undefined, plain = false) {
  const source = await readFile(join(root, `data/cache/fonts/${file}.ttf`));
  const key = hex(`v2 ${hex(source)} ${text ?? 'all'} ${plain}`).slice(0, 16);
  const cached = join(root, `data/cache/woff2/${file}-${key}.woff2`);
  if (!existsSync(cached)) {
    await mkdir(join(root, 'data/cache/woff2'), { recursive: true });
    const built = await subsetFont(source, text ?? allCharacters(source), {
      targetFormat: 'woff2',
      ...(plain ? { keepFeatures: [] } : {}),
    });
    await writeFile(cached, built);
  }
  return readFile(cached);
}

const fontFace = (css: string, weight: number, file: string, range: string) => `@font-face {
  font-family: '${css}';
  font-style: normal;
  font-weight: ${weight};
  font-display: swap;
  src: url('./fonts/${file}.woff2') format('woff2');
  unicode-range: ${range};
}`;

/** Written the way "pnpm format" would leave it, so that a build changes nothing in git. */
async function writeCss(path: string, css: string) {
  const target = join(root, path);
  await writeFile(target, await format(css, { ...(await resolveConfig(target)), parser: 'css' }));
}

const faces: string[] = [];
async function build(file: string, css: string, weight: number, range?: string) {
  const data = await woff2(file, range ? undefined : latinText);
  for (const target of ['apps/viewer/src/design/fonts', 'apps/bugbazaar/src/fonts']) {
    await mkdir(join(root, target), { recursive: true });
    await writeFile(join(root, target, `${file}.woff2`), data);
  }
  faces.push(fontFace(css, weight, file, range ?? latinRange));
  return data.byteLength;
}

let total = 0;
for (const family of FAMILIES) {
  total += await build(`${family.file}-Regular`, family.css, 400, family.range);
  total += await build(`${family.file}-Bold`, family.css, 700, family.range);
}
total += await build('NotoSansMono-Regular', 'Noto Sans Mono', 400);

// Metrics measured with HarfBuzz against Liberation Sans, which has the same widths as Arial.
faces.push(`@font-face {
  font-family: 'Noto Sans Fallback';
  src: local('Arial'), local('Liberation Sans'), local('Helvetica');
  size-adjust: 105.29%;
  ascent-override: 101.53%;
  descent-override: 27.83%;
  line-gap-override: 0%;
}`);

/*
 * The wall shows every language by its own name. A small font with only these names saves the
 * page from loading ten complete ones.
 */
const names: string[] = [];
for (const { css, file } of FAMILIES) {
  const text = LANGUAGES.filter((language) => language.font === css).map((item) => item.nativeName);
  if (text.length === 0) continue;
  const letters = [...new Set(text.join(''))].sort();
  const data = await woff2(`${file}-Bold`, letters.join(''));
  await writeFile(join(root, `apps/viewer/src/design/fonts/Names-${file}.woff2`), data);
  const range = letters.map((letter) => `U+${letter.codePointAt(0)!.toString(16)}`).join(', ');
  names.push(fontFace('Akshar Names', 700, `Names-${file}`, range));
}

const generated =
  '/* Generated by scripts/build-fonts.ts. The font files are built from the pinned Noto fonts. */';
for (const [target, rules] of [
  ['apps/viewer/src/design/fonts.css', [...faces, ...names]],
  ['apps/bugbazaar/src/fonts.css', faces],
] as const) {
  await writeCss(target, `${generated}\n\n${rules.join('\n\n')}\n`);
}

/*
 * The faulty fonts. "Bazaar Display" has Latin letters only. "Bazaar Subset" was cut down too far
 * and lost a few letters. "Bazaar Plain" lost its shaping rules, so nothing joins or reorders.
 */
const SUBSET_LOST = { Bengali: 'বণ', Gujarati: 'જવપ', Tamil: 'ப' };
const PLAIN = ['Devanagari', 'Bengali', 'Gujarati', 'Telugu', 'Malayalam'];
const faulty: string[] = [];
const plantFonts = join(root, 'apps/bugbazaar/src/plants/fonts');
await mkdir(plantFonts, { recursive: true });
async function plant(
  css: string,
  source: string,
  text: string | undefined,
  plain = false,
  range = latinRange,
) {
  const file = `${css.replace(' ', '')}-${source}`;
  await writeFile(join(plantFonts, `${file}.woff2`), await woff2(source, text, plain));
  faulty.push(fontFace(css, source.endsWith('Bold') ? 700 : 400, file, range));
}
const rangeOf = (script: string) =>
  FAMILIES.find(({ file }) => file === `NotoSans${script}`)?.range;
await plant('Bazaar Display', 'NotoSans-Bold', latinText);
for (const weight of ['Regular', 'Bold']) {
  for (const [script, lost] of Object.entries(SUBSET_LOST)) {
    const source = `NotoSans${script}-${weight}`;
    const kept = allCharacters(await readFile(join(root, `data/cache/fonts/${source}.ttf`)));
    await plant(
      'Bazaar Subset',
      source,
      [...kept].filter((char) => !lost.includes(char)).join(''),
      false,
      rangeOf(script),
    );
  }
  for (const script of PLAIN) {
    await plant('Bazaar Plain', `NotoSans${script}-${weight}`, undefined, true, rangeOf(script));
  }
}
await writeCss(
  'apps/bugbazaar/src/plants/fonts.css',
  `${generated}\n/* These fonts are faulty on purpose, for the planted bugs. */\n\n${faulty.join('\n\n')}\n`,
);

console.log(
  `Built ${faces.length - 1} web fonts, ${(total / 1024 / 1024).toFixed(1)} MB in total, and ${faulty.length} faulty ones.`,
);
