import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FONT_PROFILES, type FontProfile } from './font-profiles';
import fonts from './generated/noto.json' with { type: 'json' };

const inRepository = fileURLToPath(new URL('../../../data/cache/fonts', import.meta.url));
const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * Returns a folder with the Noto fonts a profile needs. Missing files are downloaded once, checked
 * against their pinned SHA-256, and kept in the user's cache folder.
 */
export async function notoFonts(profiles: FontProfile[]): Promise<string> {
  const prefixes: string[] = profiles.flatMap((profile) => [...FONT_PROFILES[profile]]);
  const needed = fonts.filter(({ file }) => prefixes.some((prefix) => file.startsWith(prefix)));
  const complete = async (folder: string) =>
    (await Promise.all(needed.map(({ file }) => exists(join(folder, file))))).every(Boolean);
  if (await complete(inRepository)) return inRepository;

  const cache = process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache');
  const folder = join(cache, 'akshar', 'fonts');
  await mkdir(folder, { recursive: true });
  for (const { file, url, sha256 } of needed) {
    const target = join(folder, file);
    if (await exists(target)) continue;
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`Could not download ${file}: ${response.status} from ${url}`);
    const data = new Uint8Array(await response.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== sha256) {
      throw new Error(`${file} does not match its pinned hash. It was not saved.`);
    }
    await writeFile(`${target}.part`, data);
    await rename(`${target}.part`, target);
  }
  return folder;
}

/** Finds the file of a system font by its PostScript name, which is also its Noto file name. */
export async function systemFontFile(folder: string, postScriptName: string) {
  const file = join(folder, `${postScriptName}.ttf`);
  return (await exists(file)) ? readFile(file) : undefined;
}
