import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Change, Comparison, Finding, Findings, Run, Severity } from '@akshar/capture/schema';
import { compareRuns, goneFrom } from '@akshar/checkers';
import { groupChanges } from '@akshar/checkers/changes';
import { readBaseline, readChecked, today } from './baseline';
import { summarize } from './summary';

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** Whether a report shows this run, and not an older one. */
async function shows(report: string, run: Pick<Run, 'startedAt'>): Promise<boolean> {
  const text = await readFile(join(report, 'data/run.json'), 'utf8').catch(() => undefined);
  return text !== undefined && (JSON.parse(text) as Run).startedAt === run.startedAt;
}

/** Puts the comparison into the report of the newer run, with the pictures of the older one. */
export async function addComparison(
  report: string,
  comparison: Comparison,
  after: { run: Pick<Run, 'startedAt'>; findings: Pick<Findings, 'findings'> },
  before: { folder: string; run: Run; findings: Pick<Findings, 'findings'> } | undefined,
): Promise<boolean> {
  if (!(await exists(join(report, 'akshar-report'))) || !(await shows(report, after.run))) {
    return false;
  }
  const data = join(report, 'data');
  await rm(join(data, 'before'), { recursive: true, force: true });
  if (before) {
    await mkdir(join(data, 'before/screenshots'), { recursive: true });
    for (const file of ['run.json', 'findings.json']) {
      await cp(join(before.folder, file), join(data, 'before', file));
    }
    // Only the screens that somebody will look at, because all of them can be a lot.
    const wanted = new Set(
      [...before.findings.findings, ...after.findings.findings].flatMap(({ occurrences }) =>
        occurrences.map(({ screen }) => screen),
      ),
    );
    for (const { id, screenshot } of before.run.screens) {
      if (!screenshot || !wanted.has(id)) continue;
      await cp(join(before.folder, screenshot), join(data, 'before', screenshot));
    }
  }
  await writeFile(join(data, 'compare.json'), JSON.stringify(comparison, null, 1));
  return true;
}

/** Pixels of the page around a finding, and the smallest picture. */
const AROUND = 40;
const LEAST = { width: 320, height: 120 };

/** Cuts out the place of a finding and marks it, for a comment that shows no whole report. */
export async function cropFinding(
  folder: string,
  run: Pick<Run, 'screens'>,
  finding: Finding,
  file: string,
): Promise<{ width: number; height: number } | undefined> {
  const place = finding.occurrences[0]!;
  const screen = run.screens.find(({ id }) => id === place.screen);
  if (!screen?.screenshot) return undefined;
  const picture = sharp(join(folder, screen.screenshot));
  const { width: pixels, height: rows } = await picture.metadata();
  const scale = pixels / screen.width;
  const { x, y, width, height } = place.area;
  // In pixels of the picture, which sharp wants to be whole numbers.
  const cut = (at: number, length: number, least: number, all: number) => {
    const wanted = Math.max(least, length + 2 * AROUND) * scale;
    const size = Math.min(all, Math.round(wanted));
    const start = Math.round((at + length / 2) * scale - size / 2);
    return { start: Math.min(Math.max(0, start), all - size), size };
  };
  const across = cut(x, width, LEAST.width, pixels);
  const down = cut(y, height, LEAST.height, rows);
  const outline = `<svg xmlns="http://www.w3.org/2000/svg" width="${across.size}" height="${down.size}">
    <g transform="translate(${-across.start} ${-down.start}) scale(${scale})"><rect x="${x - 3}" y="${y - 3}"
    width="${width + 6}" height="${height + 6}" rx="3" fill="none" stroke="#c81e1e" stroke-width="2"/></g></svg>`;
  await picture
    .extract({ left: across.start, top: down.start, width: across.size, height: down.size })
    .composite([{ input: Buffer.from(outline), left: 0, top: 0 }])
    .webp({ quality: 85 })
    .toFile(file);
  return { width: Math.round(across.size / scale), height: Math.round(down.size / scale) };
}

export interface CompareFlags {
  config: string;
  out?: string;
  baseline?: string;
  failOn?: Severity;
  summary?: string;
  reportUrl?: string;
  picturesUrl?: string;
}
/** Pictures in one comment. More would make it slow to read. */
const MOST_PICTURES = 5;

const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`);

/** Compares, prints, and writes report and summary. Returns whether the build should stop. */
export async function compareCommand(
  earlier: string | undefined,
  out: string,
  baselineFile: string,
  flags: CompareFlags,
): Promise<boolean> {
  const folder = join(out, 'run');
  const after = await readChecked(folder);
  const previous = join(out, 'previous');
  const from = earlier ?? ((await exists(join(previous, 'run.json'))) ? previous : undefined);
  const before = from ? { folder: from, ...(await readChecked(from)) } : undefined;
  const accepted = await readBaseline(baselineFile);
  const options = { accepted, failOn: flags.failOn, today: today() };
  const comparison = compareRuns(before, after, options);

  const all = [before, after].flatMap((side) =>
    side ? [...side.findings.findings, ...side.findings.inCode] : [],
  );
  const findings = new Map(all.map((finding) => [finding.id, finding]));
  const groups = groupChanges(comparison.changes);
  const news = [...groups.fresh, ...groups.worse, ...groups.expired];
  const print = (title: string, changes: Change[]) => {
    if (changes.length === 0) return;
    console.log(title);
    for (const { id, severity } of changes) {
      const finding = findings.get(id)!;
      const place = [finding.language, 'route' in finding && finding.route].filter(Boolean);
      console.log(`  ${id}  ${severity.padEnd(8)}  ${place.join(' ')}  ${finding.title}`);
    }
  };
  console.log(
    before
      ? `Compared with the run of ${new Date(before.run.startedAt).toLocaleString()} in ${before.folder}`
      : 'There is no earlier run, so every finding that is not accepted counts as new.',
  );
  print('New:', groups.fresh);
  print('Worse than before:', groups.worse);
  print('Accepted until a day that is over:', groups.expired);
  print('Fixed:', groups.fixed);
  const parts = [
    `${groups.fresh.length + groups.worse.length + groups.expired.length} new`,
    `${groups.fixed.length} fixed`,
    `${groups.same.length} unchanged`,
    `${groups.accepted.length} accepted`,
    groups.unchecked.length > 0 && `${groups.unchecked.length} not checked this time`,
  ];
  console.log(parts.filter(Boolean).join(', '));
  const gone = goneFrom(after, accepted);
  if (gone.length > 0) {
    console.log(`${gone.length} accepted are gone. "akshar baseline prune" takes them out.`);
  }

  const report = join(out, 'report');
  const inReport = await addComparison(report, comparison, after, before);
  if (inReport) console.log(`Report: ${report}, view "Compare"`);
  if (flags.summary) {
    const pictures = new Map<string, { url: string; width: number }>();
    if (flags.picturesUrl && inReport) {
      await mkdir(join(report, 'data/crops'), { recursive: true });
      for (const { id } of news) {
        const finding = findings.get(id)!;
        if (pictures.size === MOST_PICTURES) break;
        if (!('occurrences' in finding)) continue;
        const file = `crops/${id}.webp`;
        const size = await cropFinding(folder, after.run, finding, join(report, 'data', file));
        if (size) {
          pictures.set(id, { url: `${withSlash(flags.picturesUrl)}${file}`, width: size.width });
        }
      }
    }
    const reportURL = flags.reportUrl && withSlash(flags.reportUrl);
    const input = { comparison, run: after.run, findings, gone: gone.length, reportURL, pictures };
    await writeFile(flags.summary, summarize(input));
  }
  const failing = comparison.changes.filter(({ fails }) => fails).length;
  if (failing > 0) {
    console.error(
      failing === 1
        ? `1 new finding is ${flags.failOn} or worse.`
        : `${failing} new findings are ${flags.failOn} or worse.`,
    );
  }
  return failing > 0;
}
