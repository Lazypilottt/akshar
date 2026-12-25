/**
 * Runs Akshar on its own report in Hindi and Tamil, and fails on any finding.
 * Needs the reports of "pnpm sample-report", because those are the pages it looks at.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Findings } from '@akshar/capture/schema';
import { root } from './lib';

const command = ['-s', 'akshar', 'run', '--config', 'apps/viewer/akshar.config.ts', '--fresh'];
const { status } = spawnSync('pnpm', [...command, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
if (status !== 0) process.exit(status ?? 1);

const run = join(root, 'apps/viewer/.akshar/self/run');
const { findings, inCode } = JSON.parse(
  readFileSync(join(run, 'findings.json'), 'utf8'),
) as Findings;
for (const { severity, language, route, title, cause, fix } of findings) {
  console.error(`\n${severity}, ${language}, ${route}\n  ${title}\n  ${cause}\n  ${fix}`);
}
for (const { severity, code, title, fix } of inCode) {
  console.error(`\n${severity}, ${code.file}:${code.line}\n  ${title}\n  ${fix}`);
}
const count = findings.length + inCode.length;
if (count > 0) {
  console.error(`\nThe report has ${count === 1 ? 'a finding' : `${count} findings`} of its own.`);
  process.exit(1);
}
