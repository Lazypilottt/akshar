import { createHash } from 'node:crypto';
import { access, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  findings as findingsSchema,
  run as runSchema,
  type Capture,
  type Findings,
  type Run,
  type Screen,
} from './schema';

const json = (value: unknown) => `${JSON.stringify(value, null, 1)}\n`;

/** Reads run.json, and says clearly when it comes from an unknown version. */
export async function readRun(folder: string): Promise<Run> {
  const file = join(folder, 'run.json');
  const text = await readFile(file, 'utf8').catch(() => {
    throw new Error(`There is no run in ${folder}. Start one with "akshar run".`);
  });
  const result = runSchema.safeParse(JSON.parse(text));
  if (!result.success) {
    const [issue] = result.error.issues;
    throw new Error(`${file}: ${issue!.path.join('.')}: ${issue!.message}`);
  }
  return result.data;
}

/** The findings of a run that was checked, by this version or an older one. */
export async function readFindings(folder: string): Promise<Findings> {
  const text = await readFile(join(folder, 'findings.json'), 'utf8').catch(() => {
    throw new Error(`There are no findings in ${folder}. Start with "akshar run".`);
  });
  return findingsSchema.parse(JSON.parse(text));
}

export async function readCapture(folder: string, screen: Screen): Promise<Capture> {
  return JSON.parse(await readFile(join(folder, screen.capture!), 'utf8')) as Capture;
}

/** The translations of a language by key. Empty when the run has no translation files. */
export async function readRunMessages(
  folder: string,
  run: Pick<Run, 'messages'>,
  language: string,
): Promise<Record<string, string>> {
  const file = run.messages[language];
  if (!file) return {};
  return JSON.parse(await readFile(join(folder, file), 'utf8')) as Record<string, string>;
}

/** The files of one run. The order of writing decides nothing, so results do not depend on it. */
export class Store {
  private readonly fonts = new Set<string>();
  constructor(readonly folder: string) {}

  /** Keeps the run that is there when it can be continued; otherwise moves it to ../previous. */
  async prepare(configHash: string, fresh: boolean): Promise<Run | undefined> {
    const existing = await readRun(this.folder).catch(() => undefined);
    if (existing && !fresh && !existing.finishedAt && existing.configHash === configHash) {
      for (const file of await readdir(join(this.folder, 'fonts')).catch(() => [])) {
        this.fonts.add(`fonts/${file}`);
      }
      return existing;
    }
    if (existing) {
      const previous = join(this.folder, '../previous');
      await rm(previous, { recursive: true, force: true });
      await rename(this.folder, previous);
    } else if ((await readdir(this.folder).catch(() => [])).length > 0) {
      throw new Error(`${this.folder} is not empty and holds no run. Choose another folder.`);
    }
    for (const part of ['captures', 'screenshots', 'fonts', 'dom', 'messages']) {
      await mkdir(join(this.folder, part), { recursive: true });
    }
    return undefined;
  }

  has = (path: string) =>
    access(join(this.folder, path)).then(
      () => true,
      () => false,
    );

  async writeRun(run: Run) {
    const target = join(this.folder, 'run.json');
    await writeFile(`${target}.part`, json(run));
    await rename(`${target}.part`, target);
  }

  async writeScreen(id: string, capture: Capture, image: Buffer, html: string) {
    await Promise.all([
      writeFile(join(this.folder, `captures/${id}.json`), JSON.stringify(capture)),
      writeFile(join(this.folder, `screenshots/${id}.webp`), image),
      writeFile(join(this.folder, `dom/${id}.html.gz`), gzipSync(html, { level: 6 })),
    ]);
  }

  /** Saves the translations of a language and returns the path in the run folder. */
  async writeMessages(language: string, messages: Record<string, string>): Promise<string> {
    const path = `messages/${language}.json`;
    await writeFile(join(this.folder, path), json(messages));
    return path;
  }

  /** Saves a font file once and returns its path in the run folder. */
  async writeFont(data: Buffer): Promise<string> {
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 16);
    const path = `fonts/${hash}.${extensionOf(data)}`;
    if (!this.fonts.has(path)) {
      this.fonts.add(path);
      await writeFile(join(this.folder, path), data);
    }
    return path;
  }
}

/** Font files say what they are in their first four bytes. */
function extensionOf(data: Buffer): string {
  const tag = data.toString('latin1', 0, 4);
  return { wOF2: 'woff2', wOFF: 'woff', OTTO: 'otf', ttcf: 'ttc' }[tag] ?? 'ttf';
}
