import { access, cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readCapture, readRun } from '@akshar/capture';
import { THUMBNAIL_WIDTH, thumbnailShape } from '@akshar/capture/kinds';
import type { Run } from '@akshar/capture/schema';

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** The built viewer: next to the published command, or in the repository. */
async function viewerFolder(): Promise<string> {
  for (const place of ['../viewer', '../../../apps/viewer/dist']) {
    const folder = fileURLToPath(new URL(place, import.meta.url));
    if (await exists(join(folder, 'index.html'))) return folder;
  }
  throw new Error('The viewer is not built. Run "pnpm --filter @akshar/viewer build" first.');
}

/**
 * Builds the report: the viewer and the data of one run, in a folder that any file server can
 * show. Fonts and DOM snapshots stay in the run folder, because apps may not own the right to
 * publish their fonts.
 */
export async function buildReport(run: string, out: string): Promise<void> {
  const { screens, viewports } = await readRun(run);
  const viewer = await viewerFolder();
  const old = await readdir(out).catch((): string[] => []);
  if (old.length > 0 && !old.includes('akshar-report')) {
    throw new Error(`${out} is not empty and holds no report. Choose another folder.`);
  }
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'data'), { recursive: true });
  // Marks the folder as ours, so that a later build may replace it.
  await writeFile(join(out, 'akshar-report'), '');
  await cp(viewer, out, { recursive: true });
  for (const part of ['run.json', 'findings.json', 'captures', 'screenshots']) {
    await cp(join(run, part), join(out, 'data', part), { recursive: true });
  }
  const captured = screens.filter((screen) => screen.status === 'ok');
  await writeThumbnails(captured, viewports, run, join(out, 'data/thumbs'));
  await writeFile(join(out, 'data/strings.json'), JSON.stringify(await strings(captured, run)));
}

/** The top of every screen in one shape per viewport, so that the wall stays a tidy grid. */
async function writeThumbnails(
  screens: Run['screens'],
  viewports: Run['viewports'],
  run: string,
  folder: string,
) {
  await mkdir(folder);
  const waiting = [...screens];
  const work = async () => {
    for (let screen = waiting.shift(); screen; screen = waiting.shift()) {
      const viewport = viewports.find((item) => item.name === screen.viewport)!;
      const height = Math.round(THUMBNAIL_WIDTH * thumbnailShape(viewport));
      await sharp(join(run, screen.screenshot!))
        .resize(THUMBNAIL_WIDTH, height, { fit: 'cover', position: 'top' })
        .webp({ quality: 70, effort: 2 })
        .toFile(join(folder, `${screen.id}.webp`));
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
}

/** All texts per screen and language, for the search field of the report. */
async function strings(screens: Run['screens'], run: string) {
  const cells = new Map<string, { route: string; language: string; texts: Set<string> }>();
  for (const screen of screens) {
    const { route, language } = screen;
    const name = `${route} ${language}`;
    const cell = cells.get(name) ?? { route, language, texts: new Set<string>() };
    cells.set(name, cell);
    for (const { text, key } of (await readCapture(run, screen)).texts) {
      cell.texts.add(text);
      if (key) cell.texts.add(key);
    }
  }
  return [...cells.values()].map(({ texts, ...cell }) => ({ ...cell, texts: [...texts] }));
}
