import { access, cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRun } from '@akshar/capture';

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
  await readRun(run);
  const viewer = await viewerFolder();
  const old = await readdir(out).catch(() => []);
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
}
