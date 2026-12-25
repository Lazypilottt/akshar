/** Runs Akshar, compares with the earlier run, and tells the next steps what came out. */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { input, output, pagesFolder, warn } from './actions.ts';

interface Run {
  startedAt: string;
  screens: { status: string }[];
}
interface Comparison {
  changes: { status: string; fails?: boolean; accepted?: object; expired?: boolean }[];
}
const read = <T>(file: string): T | undefined =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined;

const temp = process.env['RUNNER_TEMP'] ?? '.';
const name = input('AKSHAR_NAME') || 'akshar-report';
const out = resolve(temp, 'akshar', name);
const saved = resolve(temp, 'akshar-earlier', name);
const summary = join(out, 'summary.md');
const [program = 'npx', ...first] = input('AKSHAR_COMMAND').split(/\s+/);
const config = ['--config', input('AKSHAR_CONFIG') || 'akshar.config.ts', '--out', out];

/** Returns the exit code. The output goes to the log of the workflow. */
function akshar(...args: string[]): number {
  const { status, error } = spawnSync(program, [...first, ...args], { stdio: 'inherit' });
  if (error) throw error;
  return status ?? 1;
}

const failOn = input('AKSHAR_FAIL_ON') || 'serious';
if (!['critical', 'serious', 'minor', 'never'].includes(failOn)) {
  throw new Error(`fail-on: "${failOn}" is not critical, serious, minor or never.`);
}

mkdirSync(out, { recursive: true });
rmSync(summary, { force: true });
const extra = input('AKSHAR_ARGS').split(/\s+/).filter(Boolean);
const code = akshar('run', ...config, '--fresh', ...extra);
const run = read<Run>(join(out, 'run/run.json'));
const captured = run?.screens.filter(({ status }) => status === 'ok').length ?? 0;
if (!run || captured === 0 || !existsSync(join(out, 'run/findings.json'))) {
  console.error('Akshar could not check any screen. The lines above say why.');
  output('failed', 'run');
  process.exit(0);
}
const missing = run.screens.length - captured;
if (missing > 0) warn(`${missing} of ${run.screens.length} screens could not be captured.`);
else if (code !== 0) throw new Error(`"akshar run" ended with the code ${code}.`);

const flags = [...config, '--summary', summary];
if (failOn !== 'never') flags.push('--fail-on', failOn);
const branch = input('AKSHAR_PAGES_BRANCH');
if (branch) {
  const repository = process.env['GITHUB_REPOSITORY'] ?? '';
  const [owner = '', project = ''] = repository.split('/');
  const isOwnSite = project.toLowerCase() === `${owner.toLowerCase()}.github.io`;
  const usual = `https://${owner.toLowerCase()}.github.io/${isOwnSite ? '' : `${project}/`}`;
  const site = (input('AKSHAR_PAGES_URL') || usual).replace(/\/*$/, '/');
  const folder = pagesFolder(name);
  // The site needs a minute until it has the new report. The branch has the pictures at once.
  const server = process.env['GITHUB_SERVER_URL'] ?? 'https://github.com';
  flags.push('--report-url', `${site}${folder}/`);
  flags.push('--pictures-url', `${server}/${repository}/raw/${branch}/${folder}/data/`);
}

const given = input('AKSHAR_EARLIER');
if (given && !existsSync(join(given, 'run.json'))) {
  throw new Error(`earlier-run: there is no run in ${given}.`);
}
const earlier = given ? resolve(given) : saved;
const nothing = join(out, 'previous');
rmSync(nothing, { recursive: true, force: true });
let status = existsSync(join(earlier, 'run.json'))
  ? akshar('compare', earlier, ...flags)
  : akshar('compare', ...flags);
if (!existsSync(summary) && existsSync(join(earlier, 'run.json'))) {
  // For example after an update of Akshar that writes its files in another way.
  warn('The earlier run cannot be compared with this one, so all findings count as new.');
  status = akshar('compare', ...flags);
}
if (!existsSync(summary)) {
  output('failed', 'compare');
  process.exit(0);
}

// The next pull requests need the findings and the pictures of this run, but not the captures.
rmSync(saved, { recursive: true, force: true });
mkdirSync(saved, { recursive: true });
for (const part of ['run.json', 'findings.json', 'screenshots']) {
  const from = join(out, 'run', part);
  if (existsSync(from)) cpSync(from, join(saved, part), { recursive: true });
}

const changes = read<Comparison>(join(out, 'report/data/compare.json'))?.changes ?? [];
const isNew = ({ status, accepted, expired }: Comparison['changes'][number]) =>
  expired ?? (!accepted && (status === 'new' || status === 'worse'));
output('new', changes.filter(isNew).length);
output('report', join(out, 'report'));
output('run', join(out, 'run'));
output('earlier', saved);
output('summary', summary);
output('failed', status === 0 ? '' : 'findings');
