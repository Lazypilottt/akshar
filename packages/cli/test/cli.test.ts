import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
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
  expect(narrow.fontProfiles).toEqual([{ name: 'noto' }]);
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
