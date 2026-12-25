/**
 * Makes the reports that the stories and tests of the viewer show, with the demo shop:
 * one with suggested fixes, one in three browsers, and one that compares two builds of the shop.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Findings } from '@akshar/capture/schema';
import { root } from './lib';

const OUT = 'apps/viewer/.akshar';
const start = (command: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
const akshar = (command: string, out: string, flags: string, env?: Record<string, string>) =>
  start(
    'pnpm',
    [
      ...['-s', 'akshar', ...command.split(' '), '--config', 'apps/bugbazaar/akshar.config.ts'],
      ...['--out', out, ...flags.split(' ').filter(Boolean)],
    ],
    env,
  );

const wanted = process.argv.slice(2);
const wants = (name: string) => wanted.length === 0 || wanted.includes(name);

if (wants('main')) {
  akshar(
    'run',
    OUT,
    '--languages hi,ta,te,ur --routes /,/product,/cart,/checkout,/profile --viewports phone-small,desktop',
  );
  akshar('fix', OUT, '');
}
if (wants('browsers')) {
  akshar(
    'run',
    `${OUT}/browsers`,
    '--languages hi,ta,ur --routes /,/search,/order --viewports phone --engines chromium,firefox,webkit',
  );
}
if (wants('compare')) {
  const out = `${OUT}/compare`;
  const file = join(root, out, 'akshar.baseline.json');
  for (const build of ['before', 'after']) {
    start('pnpm', ['-s', '--filter', '@akshar/bugbazaar', `build:${build}`]);
    const flags =
      '--languages hi,ta,te,ur --routes /,/product,/cart,/checkout,/profile --viewports phone --fresh';
    akshar('run', out, flags, { SHOP_BUILD: `dist-${build}` });
  }
  rmSync(file, { force: true });
  const { findings } = JSON.parse(
    readFileSync(join(root, out, 'run/findings.json'), 'utf8'),
  ) as Findings;
  const known = findings.find(({ class: kind }) => kind === 'format')!;
  const reason = 'The shop changes all dates in March.';
  const flags = ['--config', 'apps/bugbazaar/akshar.config.ts', '--out', out, '--baseline', file];
  start('pnpm', ['-s', 'akshar', 'baseline', 'accept', known.id, ...flags, '--reason', reason]);
  start('pnpm', ['-s', 'akshar', 'compare', ...flags]);
}
