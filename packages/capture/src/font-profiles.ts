import { mkdir, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { LaunchOptions } from 'playwright';
import { Font } from '@akshar/script/shape';
import noto from './generated/noto.json' with { type: 'json' };

/** The name of a font for style sheets: "Noto Sans Tamil" for NotoSansTamil-Bold.ttf. */
export const familyOf = (file: string) =>
  file.replace(/[-.].*$/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2');

/** Every font that a profile can have. */
export const NOTO_FAMILIES = [...new Set(noto.map(({ file }) => familyOf(file)))];
const startingWith = (name: string) => NOTO_FAMILIES.filter((family) => family.startsWith(name));

/** The fonts for Latin letters, symbols and emoji, which every phone has. */
export const BASE_FAMILIES = [
  ...['Noto Sans', 'Noto Sans Mono'],
  ...['Noto Sans Symbols', 'Noto Sans Symbols 2', 'Noto Color Emoji'],
];

/**
 * Which system fonts the browser can see during a capture. The machine's own fonts would make a
 * run differ from one computer to the next, so the browser gets a fontconfig file with a fixed set.
 */
export const FONT_PROFILES = {
  /** Noto Sans for every script, much like a current Android phone or a Chromebook. */
  noto: [...startingWith('Noto Sans'), 'Noto Nastaliq Urdu', 'Noto Color Emoji'],
  /** Serif fonts for the Indian scripts, so that a fallback is easy to see next to sans web fonts. */
  contrast: [
    ...BASE_FAMILIES,
    'Noto Sans Math',
    ...startingWith('Noto Serif'),
    'Noto Naskh Arabic',
  ],
  /**
   * Latin, symbols and Devanagari only. Anything else must come from the page's own web fonts. This is not
   * the list of a certain phone: docs/low-end-phones.md tells what phones really have. Noto Sans
   * Math is not in it, because it has some Arabic letters, which would stand in for an Urdu font.
   */
  'low-end-android': [...BASE_FAMILIES, 'Noto Sans Devanagari'],
} satisfies Record<string, string[]>;

export type FontProfile = keyof typeof FONT_PROFILES;

const config = (fonts: string, cache: string) => `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${fonts}</dir>
  <cachedir>${cache}</cachedir>
${['sans-serif', 'serif', 'system-ui', 'cursive', 'fantasy']
  .map((generic) => alias(generic, 'Noto Sans'))
  .join('\n')}
${alias('monospace', 'Noto Sans Mono')}
</fontconfig>
`;
const alias = (generic: string, family: string) =>
  `  <alias binding="strong"><family>${generic}</family><prefer><family>${family}</family></prefer></alias>`;

const filesOf = async (families: string[], fontFolder: string) =>
  (await readdir(fontFolder)).filter((file) => families.includes(familyOf(file)));

/**
 * Prepares a set of fonts in `folder` from a folder of Noto fonts, and returns the options that
 * start a browser with these fonts and no others. Only Linux reads fontconfig; elsewhere the
 * browser keeps its fonts.
 */
export async function prepareFonts(
  families: string[],
  fontFolder: string,
  folder: string,
): Promise<LaunchOptions & { env: Record<string, string> }> {
  const fonts = resolve(folder, 'fonts');
  await mkdir(fonts, { recursive: true });
  const wanted = await filesOf(families, fontFolder);
  const present = await readdir(fonts);
  for (const file of present) {
    if (!wanted.includes(file)) await rm(join(fonts, file));
  }
  for (const file of wanted) {
    if (!present.includes(file)) await symlink(resolve(fontFolder, file), join(fonts, file));
  }
  const file = resolve(folder, 'fonts.conf');
  await writeFile(file, config(fonts, resolve(folder, 'cache')));
  return {
    env: { ...(process.env as Record<string, string>), FONTCONFIG_FILE: file },
    // The sandbox of Firefox keeps pages away from files in other places than the usual ones, and
    // without its fonts a page is nothing but boxes. The slash at the end is needed.
    firefoxUserPrefs: { 'security.sandbox.content.read_path_whitelist': `${fonts}/` },
  };
}

/** The characters that a set of fonts has, written like the unicode-range of a style sheet. */
export async function charactersOf(families: string[], fontFolder: string): Promise<string> {
  const files = await filesOf(families, fontFolder);
  const fonts = await Promise.all(
    files.map(async (file) => new Font(await readFile(join(fontFolder, file)))),
  );
  const characters = [...new Set(fonts.flatMap((font) => font.characters))].sort((a, b) => a - b);
  const ranges: [from: number, to: number][] = [];
  for (const character of characters) {
    const last = ranges.at(-1);
    if (last?.[1] === character - 1) last[1] = character;
    else ranges.push([character, character]);
  }
  const hex = (character: number) => character.toString(16).toUpperCase();
  return ranges.map(([from, to]) => `U+${hex(from)}${from === to ? '' : `-${hex(to)}`}`).join(', ');
}
