import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { resolveConfig } from '@akshar/capture';
import { applyFlags, checkStress, createProgram } from '../src/cli';
import { buildReport } from '../src/report';

test('lists its commands in the help text', () => {
  const help = createProgram().helpInformation();
  for (const name of ['run', 'report', 'eval', 'strings', 'fix', 'baseline', 'compare']) {
    expect(help).toMatch(new RegExp(`^\\s+${name}\\b`, 'm'));
  }
});

const config = resolveConfig(
  {
    baseURL: 'http://localhost:3000',
    routes: ['/', { path: '/cart' }],
    languages: ['hi', 'ta'],
    switchLanguage: { by: 'header' },
    fontProfiles: ['noto', { name: 'low-end-android', viewports: ['phone'] }],
  },
  '/app',
);

test('flags narrow the config', () => {
  const narrow = applyFlags(config, {
    config: '',
    languages: ['ta'],
    routes: ['/cart'],
    viewports: ['desktop'],
    concurrency: 2,
  });
  expect(narrow.languages).toEqual(['ta']);
  expect(narrow.routes).toEqual([{ path: '/cart' }]);
  expect(narrow.viewports.map((viewport) => viewport.name)).toEqual(['desktop']);
  expect(narrow.fontProfiles.map((profile) => profile.name)).toEqual(['noto']);
  expect(narrow.concurrency).toBe(2);
});

test('a flag with an unknown name says which names there are', () => {
  expect(() => applyFlags(config, { config: '', languages: ['te'] })).toThrow(
    'The config has no language "te". It has: hi, ta.',
  );
});

test('stress text goes to its own folder, and says when it cannot be made', () => {
  expect(applyFlags(config, { config: '', pseudo: true }).out).toBe('/app/.akshar/pseudo');
  expect(applyFlags(config, { config: '', pseudo: true, out: 'x' }).out).toBe('x');
  expect(() => checkStress(config)).not.toThrow();
  expect(() => checkStress({ ...config, sourceLanguage: 'de' })).toThrow('made from English');
  expect(() => checkStress({ ...config, languages: ['hi', 'fr'] })).toThrow(
    'There is no stress text for fr. There is for: hi, mr,',
  );
});

test('a report never replaces a folder that holds other things', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'akshar-report-'));
  await expect(buildReport(join(folder, 'none'), folder)).rejects.toThrow('There is no run in');
  await mkdir(join(folder, 'run'));
  await mkdir(join(folder, 'mine'));
  await writeFile(join(folder, 'mine/thesis.txt'), 'mine');
  await writeFile(
    join(folder, 'run/run.json'),
    JSON.stringify({
      ...{ schemaVersion: '1.0', name: 'x', mode: 'translations', allowWords: [], configHash: 'x' },
      ...{ startedAt: new Date().toISOString(), baseURL: 'x', sourceLanguage: 'en' },
      ...{ languages: [], viewports: [], engines: [], fontProfiles: [], systemFonts: {} },
      ...{ routes: [], screens: [] },
    }),
  );
  await expect(buildReport(join(folder, 'run'), join(folder, 'mine'))).rejects.toThrow(
    /holds no report|viewer is not built/,
  );
});

test('fix asks nobody when the config does not say whom', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'akshar-fix-'));
  const file = join(folder, 'akshar.config.mjs');
  const app = {
    ...{ baseURL: 'http://localhost:3000', routes: ['/'], languages: ['hi'] },
    switchLanguage: { by: 'header' },
  };
  await writeFile(file, `export default ${JSON.stringify(app)}`);
  const fix = (...flags: string[]) =>
    createProgram().parseAsync(['fix', '--config', file, ...flags], { from: 'user' });
  await expect(fix()).rejects.toThrow('The config has no "fixer"');
  await expect(fix('--show')).rejects.toThrow('There is no run in');
});

test('fix prints the suggestions and puts them into the report', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'akshar-fix-'));
  await mkdir(join(folder, 'out/run/messages'), { recursive: true });
  await mkdir(join(folder, 'out/report/data'), { recursive: true });
  const write = (file: string, value: unknown) =>
    writeFile(join(folder, 'out', file), JSON.stringify(value));
  const run = {
    ...{ schemaVersion: '1.2', name: 'x', mode: 'translations', allowWords: [], configHash: 'x' },
    ...{ startedAt: new Date().toISOString(), baseURL: 'x', sourceLanguage: 'en' },
    ...{ languages: ['hi'], viewports: [], engines: [], fontProfiles: [], systemFonts: {} },
    ...{ messages: { en: 'messages/en.json', hi: 'messages/hi.json' }, routes: [], screens: [] },
  };
  await write('run/run.json', run);
  await write('report/akshar-report', '');
  await write('run/messages/en.json', { go: 'Go' });
  await write('run/messages/hi.json', { go: 'जाएँ' });
  await write('run/findings.json', { schemaVersion: '1.2', findings: [], inCode: [] });
  const file = join(folder, 'akshar.config.mjs');
  await writeFile(
    file,
    `const nobody = () => Promise.resolve([]);
    export default { baseURL: 'http://localhost:3000', routes: ['/'], languages: ['hi'], out: 'out',
      switchLanguage: { by: 'header' },
      fixer: { provider: { name: 'A list', shorten: nobody, translateBack: nobody, compare: nobody } } };`,
  );
  const lines: string[] = [];
  const log = vi.spyOn(console, 'log').mockImplementation((line: string) => void lines.push(line));
  await createProgram().parseAsync(['fix', '--config', file], { from: 'user' });
  log.mockRestore();
  expect(lines[0]).toContain('0 of 0 texts have a shorter translation that fits, from A list.');
  const saved = JSON.parse(
    await readFile(join(folder, 'out/report/data/fixes.json'), 'utf8'),
  ) as object;
  expect(saved).toMatchObject({ provider: { name: 'A list' }, css: [], translations: [] });
});
