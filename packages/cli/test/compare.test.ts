import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeEach, expect, test } from 'vitest';
import {
  SCHEMA_VERSION,
  type Comparison,
  type Finding,
  type Findings,
  type Run,
  type Severity,
} from '@akshar/capture/schema';
import { accept, daysFromNow, prune, readBaseline, today } from '../src/baseline';
import { compareCommand, cropFinding } from '../src/compare';
import { plain, summarize } from '../src/summary';

const finding = (id: string, severity: Severity = 'serious', text = 'खोजें'): Finding => ({
  ...{ id, class: 'overflow', severity, route: 'home', language: 'hi' },
  ...{ selector: '.search', text, title: `Button “${text}” is cut off`, cause: '', fix: '' },
  message: {
    id: 'overflow.cut',
    params: { role: 'Button', text, language: 'hi', need: 90, room: 60, place: '.search' },
  },
  occurrences: [
    {
      ...{ screen: 'home--hi', text: 0, severity },
      message: { id: 'overflow.cut', params: {} },
      area: { x: 100, y: 400, width: 60, height: 20 },
    },
  ],
});

/** A folder as "akshar run" leaves it, with one screen. */
async function writeRun(folder: string, startedAt: string, findings: Finding[]) {
  await mkdir(join(folder, 'screenshots'), { recursive: true });
  const run: Run = {
    ...{ schemaVersion: SCHEMA_VERSION, name: 'Shop', mode: 'translations', allowWords: [] },
    ...{ configHash: 'x', startedAt, finishedAt: startedAt, baseURL: 'http://localhost' },
    ...{ sourceLanguage: 'en', languages: ['hi'], systemFonts: {} },
    routes: [{ id: 'home', path: '/', name: 'Home' }],
    viewports: [{ name: 'phone', width: 360, height: 800, scale: 2 }],
    engines: [{ name: 'chromium', version: '1' }],
    fontProfiles: ['noto'],
    screens: [
      {
        ...{ id: 'home--hi', route: 'home', language: 'hi', viewport: 'phone' },
        ...{ engine: 'chromium', fonts: 'noto', url: 'http://localhost/', status: 'ok' },
        ...{ width: 360, height: 800, texts: 1, screenshot: 'screenshots/home--hi.webp' },
      },
    ],
  } as unknown as Run;
  const checked: Findings = {
    schemaVersion: SCHEMA_VERSION,
    findings,
    inCode: [],
    notes: [],
  } as never;
  await writeFile(join(folder, 'run.json'), JSON.stringify(run));
  await writeFile(join(folder, 'findings.json'), JSON.stringify(checked));
  await sharp({ create: { width: 720, height: 1600, channels: 3, background: '#ffffff' } })
    .webp()
    .toFile(join(folder, 'screenshots/home--hi.webp'));
  return run;
}

let out: string;
let file: string;
beforeEach(async () => {
  out = await mkdtemp(join(tmpdir(), 'akshar-compare-'));
  file = join(out, 'akshar.baseline.json');
});

test('accepts findings with a reason and a last day, and takes out those that are gone', async () => {
  await writeRun(join(out, 'run'), '2027-01-01T10:00:00.000Z', [finding('one'), finding('two')]);
  const how = { reason: 'Waits for the redesign.', until: daysFromNow(30) };
  await accept(file, join(out, 'run'), { ids: 'all', ...how });
  // Accepting it again gives it the new reason.
  await accept(file, join(out, 'run'), { ids: ['two'], ...how, reason: 'Fine for good.' });
  expect(await readBaseline(file)).toMatchObject([
    { id: 'one', reason: 'Waits for the redesign.', route: 'home', language: 'hi' },
    { id: 'two', reason: 'Fine for good.', until: how.until },
  ]);

  await writeRun(join(out, 'run'), '2027-01-02T10:00:00.000Z', [finding('two')]);
  expect(await prune(file, join(out, 'run'))).toMatchObject([{ id: 'one' }]);
  expect(await readBaseline(file)).toMatchObject([{ id: 'two' }]);
});

test('says what is wrong with a request to accept', async () => {
  const run = join(out, 'run');
  await writeRun(run, '2027-01-01T10:00:00.000Z', [finding('one')]);
  const how = { ids: ['one'], reason: 'Later', until: today() };
  await expect(accept(file, run, { ...how, ids: ['three'] })).rejects.toThrow('no finding three');
  await expect(accept(file, run, { ...how, reason: ' ' })).rejects.toThrow('--reason');
  await expect(accept(file, run, { ...how, until: daysFromNow(-1) })).rejects.toThrow(
    'day to come',
  );
  await expect(accept(file, run, { ...how, until: 'soon' })).rejects.toThrow('day to come');
  expect(await readBaseline(file)).toEqual([]);
  await accept(file, run, how);
  await writeFile(file, (await readFile(file, 'utf8')).replace('"Later"', '""'));
  await expect(readBaseline(file)).rejects.toThrow('accepted.0.reason');
});

test('compares with the run before, and puts it into the report', async () => {
  const report = join(out, 'report');
  await mkdir(join(report, 'data'), { recursive: true });
  await writeRun(join(out, 'previous'), '2027-01-01T10:00:00.000Z', [finding('one')]);
  const run = await writeRun(join(out, 'run'), '2027-01-02T10:00:00.000Z', [finding('two')]);
  await writeFile(join(report, 'akshar-report'), '');
  await writeFile(join(report, 'data/run.json'), JSON.stringify(run));

  const flags = { config: '', failOn: 'serious' as const, summary: join(out, 'summary.md') };
  const picturesUrl = 'https://example.com/data';
  expect(await compareCommand(undefined, out, file, { ...flags, picturesUrl })).toBe(true);
  const read = async (name: string) =>
    JSON.parse(await readFile(join(report, 'data', name), 'utf8')) as unknown;
  expect(await read('compare.json')).toMatchObject({
    before: { startedAt: '2027-01-01T10:00:00.000Z' },
    changes: [
      { id: 'two', status: 'new', fails: true },
      { id: 'one', status: 'fixed' },
    ],
  });
  expect(await read('before/run.json')).toMatchObject({ startedAt: '2027-01-01T10:00:00.000Z' });
  await readFile(join(report, 'data/before/screenshots/home--hi.webp'));
  await readFile(join(report, 'data/crops/two.webp'));
  const summary = await readFile(flags.summary, 'utf8');
  expect(summary).toContain('<img src="https://example.com/data/crops/two.webp" width="320"');

  await accept(file, join(out, 'run'), { ids: ['two'], reason: 'Later', until: today() });
  expect(await compareCommand(undefined, out, file, flags)).toBe(false);
});

test('marks the finding in the picture of a comment', async () => {
  const run = await writeRun(join(out, 'run'), '2027-01-01T10:00:00.000Z', []);
  const picture = join(out, 'crop.webp');
  const size = await cropFinding(join(out, 'run'), run, finding('one'), picture);
  expect(size).toEqual({ width: 320, height: 120 });
  const { data, info } = await sharp(picture).raw().toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width: 640, height: 240 });
  const isRed = (x: number, y: number) => {
    const at = (y * info.width + x) * info.channels;
    return data[at]! > 150 && data[at + 1]! < 100;
  };
  // The place is 100 to 160 px from the left, and the cut starts at the left edge of the page.
  expect(isRed(2 * 97, 120)).toBe(true);
  expect(isRed(2 * 163, 120)).toBe(true);
  expect(isRed(2 * 130, 120)).toBe(false);
  // Places have fractions of a pixel, and can reach over the edge of the page.
  for (const area of [
    { x: 40.33, y: 790.6, width: 290.71, height: 21.4 },
    { x: -5.5, y: -3.2, width: 380.9, height: 2000.1 },
  ]) {
    const odd = finding('odd');
    odd.occurrences[0]!.area = area;
    expect(await cropFinding(join(out, 'run'), run, odd, picture)).toMatchObject({ width: 360 });
  }
});

const comparison = (changes: Comparison['changes'], failOn?: Severity): Comparison => ({
  schemaVersion: SCHEMA_VERSION,
  before: { name: 'Shop', startedAt: '2027-01-01T10:00:00.000Z' },
  ...(failOn && { failOn }),
  changes,
});
const summaryOf = (
  changes: Comparison['changes'],
  findings: Finding[],
  more: Partial<Parameters<typeof summarize>[0]> = {},
) =>
  summarize({
    comparison: comparison(changes, 'serious'),
    run: { screens: [], routes: [{ id: 'home', path: '/', name: 'Home' }] },
    findings: new Map(findings.map((item) => [item.id, item])),
    gone: 0,
    ...more,
  });

test('writes a summary that a reviewer can act on', () => {
  const summary = summaryOf(
    [
      { id: 'one', status: 'new', severity: 'serious', fails: true },
      { id: 'two', status: 'fixed', severity: 'minor' },
    ],
    [finding('one'), finding('two', 'minor')],
    { reportURL: 'https://example.com/report/' },
  );
  expect(summary).toMatchInlineSnapshot(`
    "## Akshar: 1 new finding

    |  | Critical | Serious | Minor |
    | --- | ---: | ---: | ---: |
    | **New** | 0 | 1 | 0 |
    | Fixed | 0 | 0 | 1 |
    | Unchanged | 0 | 0 | 0 |

    Compared with the run of 1 January 2027 at 10:00 UTC.

    **The check fails**, because 1 of them is serious or worse. Fix it, or accept a finding for a while, with a reason:

    \`\`\`bash
    akshar baseline accept one --reason "..."
    \`\`\`

    [Open the report](https://example.com/report/#/compare)

    ### New

    **[Button “खोजें” is cut off](https://example.com/report/#/compare?finding=one)**<br>
    Serious, Home, Hindi. \`one\`

    The Hindi text is 90 px wide, but only 60 px are visible. Use min-width instead of a fixed width on .search, or let the text wrap.

    <details><summary>Fixed: 1</summary>

    - Button “खोजें” is cut off (minor, Home, Hindi)

    </details>
    "
  `);
});

test('says so when nothing is new, and when screens are missing', () => {
  const screens = [{ status: 'ok' }, { status: 'failed' }] as Run['screens'];
  const summary = summaryOf([], [], { run: { screens, routes: [] }, gone: 1 });
  expect(summary).toContain('## Akshar: no new findings');
  expect(summary).toContain('**1 screen of 2 could not be captured.**');
  expect(summary).toContain('1 accepted finding is gone.');
  expect(summary).not.toContain('The check fails');
});

test('keeps texts of the app from doing anything in the comment', () => {
  expect(plain('<img src=x> @octocat fixes #12\n# *Big* [link](http://x) `code` a_b|c')).toBe(
    '&lt;img src=x&gt; @<!-- -->octocat fixes #<!-- -->12 #<!-- --> \\*Big\\* \\[link\\](http://x) \\`code\\` a\\_b\\|c',
  );
  const nasty = finding('one', 'serious', '</details><script>@everyone');
  const summary = summaryOf([{ id: 'one', status: 'new', severity: 'serious' }], [nasty]);
  expect(summary).not.toMatch(/<script|@everyone/);
});

test('keeps a long list short', () => {
  const findings = Array.from({ length: 400 }, (_, index) => finding(`f${index}`));
  const changes = findings.map(({ id }, index) => ({
    ...{ id, severity: 'serious' as const },
    status: index < 200 ? ('new' as const) : ('fixed' as const),
  }));
  const summary = summaryOf(changes, findings);
  expect(summary).toContain('And 190 more, which stand in the report.');
  expect(summary).toContain('- and 180 more');
  expect(summary.length).toBeLessThan(20_000);
});
