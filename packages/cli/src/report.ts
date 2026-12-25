import { access, cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readCapture, readRun } from '@akshar/capture';
import {
  stripName,
  THUMBNAIL_GUTTER,
  THUMBNAIL_WIDTHS,
  thumbnailShape,
  WIDEST_IN_ROWS,
} from '@akshar/capture/kinds';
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
  const info = await readRun(run);
  const { screens } = info;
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
  // Runs that were checked by an older version have no shapes for the Microscope, and no fixes.
  for (const part of ['shaping', 'fixes.json']) {
    if (await exists(join(run, part))) {
      await cp(join(run, part), join(out, 'data', part), { recursive: true });
    }
  }
  // Filled by "akshar compare". Asking for a file that is not there would be an error in the page.
  await writeFile(join(out, 'data/compare.json'), 'null');
  const captured = screens.filter((screen) => screen.status === 'ok');
  await writeThumbnails({ ...info, screens: captured }, run, join(out, 'data/thumbs'));
  await writeFile(join(out, 'data/strings.json'), JSON.stringify(await strings(captured, run)));
}

/** Puts new fixes into a report that is there already. */
export async function updateFixes(run: string, out: string): Promise<boolean> {
  if (!(await exists(join(out, 'akshar-report')))) return false;
  await cp(join(run, 'fixes.json'), join(out, 'data/fixes.json'));
  return true;
}

/**
 * The top of every screen in one shape per viewport, so that the wall stays a tidy grid. The small
 * sizes are joined into one file per row, which keeps a wall of thousands of pictures quick.
 */
export async function writeThumbnails(
  {
    screens,
    viewports,
    sourceLanguage,
    languages,
  }: Pick<Run, 'screens' | 'viewports' | 'sourceLanguage' | 'languages'>,
  run: string,
  folder: string,
) {
  const largest = THUMBNAIL_WIDTHS.at(-1)!;
  const columns = [sourceLanguage, ...languages];
  await Promise.all(
    THUMBNAIL_WIDTHS.map((width) => mkdir(join(folder, String(width)), { recursive: true })),
  );
  const waiting = [...Map.groupBy(screens, stripName)];
  const work = async () => {
    for (let row = waiting.shift(); row; row = waiting.shift()) {
      const [name, items] = row;
      const shape = thumbnailShape(viewports.find((item) => item.name === items[0]!.viewport)!);
      const pictures = await Promise.all(
        items.map(async (screen) => ({
          screen,
          picture: await sharp(join(run, screen.screenshot!))
            .resize(largest, Math.round(largest * shape), { fit: 'cover', position: 'top' })
            .removeAlpha()
            .png({ compressionLevel: 0 })
            .toBuffer(),
        })),
      );
      const webp = { quality: 70, effort: 2 };
      for (const width of THUMBNAIL_WIDTHS) {
        const height = Math.round(width * shape);
        if (width > WIDEST_IN_ROWS) {
          for (const { screen, picture } of pictures) {
            await sharp(picture)
              .resize(width, height)
              .webp(webp)
              .toFile(join(folder, String(width), `${screen.id}.webp`));
          }
          continue;
        }
        const step = width + 2 * THUMBNAIL_GUTTER;
        const gutter = { left: THUMBNAIL_GUTTER, right: THUMBNAIL_GUTTER };
        const tiles = await Promise.all(
          pictures.map(async ({ screen, picture }) => ({
            input: await sharp(picture)
              .resize(width, height)
              .extend({ ...gutter, extendWith: 'copy' })
              .toBuffer(),
            left: columns.indexOf(screen.language) * step,
            top: 0,
          })),
        );
        const size = { width: columns.length * step, height };
        await sharp({ create: { ...size, channels: 3, background: 'white' } })
          .composite(tiles)
          .webp(webp)
          .toFile(join(folder, String(width), `${name}.webp`));
      }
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
