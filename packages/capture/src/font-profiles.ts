import { mkdir, readdir, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/**
 * Which system fonts the browser can see during a capture. The machine's own fonts would make a
 * run differ from one computer to the next, so Chromium gets a fontconfig file with a fixed set.
 */
export const FONT_PROFILES = {
  /** Noto Sans for every script, much like a current Android phone or a Chromebook. */
  noto: ['NotoSans', 'NotoNastaliqUrdu'],
  /** Serif fonts for the Indian scripts, so that a fallback is easy to see next to sans web fonts. */
  contrast: ['NotoSans-', 'NotoSansMono-', 'NotoSerif', 'NotoNaskhArabic'],
  /** Latin and Devanagari only. Anything else must come from the page's own web fonts. */
  'low-end-android': ['NotoSans-', 'NotoSansMono-', 'NotoSansDevanagari-'],
} as const;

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

/**
 * Prepares a profile in `work` from a folder of Noto fonts, and returns the environment variables
 * that make Chromium use it. Only Linux reads fontconfig; elsewhere the browser keeps its fonts.
 */
export async function prepareFontProfile(
  profile: FontProfile,
  fontFolder: string,
  work: string,
): Promise<{ FONTCONFIG_FILE: string }> {
  const folder = resolve(work, profile);
  const fonts = join(folder, 'fonts');
  await mkdir(fonts, { recursive: true });
  const present = new Set(await readdir(fonts));
  for (const file of await readdir(fontFolder)) {
    if (!FONT_PROFILES[profile].some((prefix) => file.startsWith(prefix)) || present.has(file)) {
      continue;
    }
    await symlink(resolve(fontFolder, file), join(fonts, file));
  }
  const file = join(folder, 'fonts.conf');
  await writeFile(file, config(fonts, join(folder, 'cache')));
  return { FONTCONFIG_FILE: file };
}
