import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { parse } from 'yaml';

/** The scripts of the action as GitHub starts them: with Node alone, and settings from outside. */
let temp: string;
beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'akshar-action-'));
  await writeFile(join(temp, 'event.json'), JSON.stringify({ pull_request: { number: 7 } }));
});

interface Result {
  code: number;
  log: string;
  outputs: Record<string, string>;
}
async function step(script: string, env: Record<string, string>): Promise<Result> {
  const file = join(temp, 'outputs');
  await writeFile(file, '');
  const all = {
    PATH: process.env['PATH'],
    ...{ RUNNER_TEMP: temp, GITHUB_OUTPUT: file, GITHUB_EVENT_PATH: join(temp, 'event.json') },
    ...{ GITHUB_REPOSITORY: 'Aditya/shop', GITHUB_REF_NAME: 'main', GITHUB_RUN_ID: '42' },
    ...env,
  };
  return new Promise((done) => {
    const path = join(import.meta.dirname, '../src', script);
    const child = execFile(process.execPath, [path], { env: all, cwd: temp }, (_, out, err) => {
      const lines = readFileSync(file, 'utf8').trim().split('\n');
      const outputs = Object.fromEntries(
        lines.map((line) => [line.split('=')[0], line.slice(line.indexOf('=') + 1)]),
      ) as Record<string, string>;
      done({ code: child.exitCode ?? 1, log: `${out}${err}`, outputs });
    });
  });
}

/** Stands in for the CLI: writes what a run would write, and notes how it was called. */
const FAKE = `
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [name, ...args] = process.argv.slice(2);
appendFileSync('calls', [name, ...args].join(' ') + '\\n');
const after = (flag) => args[args.indexOf(flag) + 1];
const out = after('--out');
const write = (file, value) => {
  mkdirSync(join(out, file, '..'), { recursive: true });
  writeFileSync(join(out, file), JSON.stringify(value));
};
const mode = process.env.FAKE ?? '';
if (name === 'run') {
  const status = (index) => (mode === 'nothing' || (mode === 'some' && index === 0) ? 'failed' : 'ok');
  write('run/run.json', { startedAt: 'now', screens: [0, 1].map((i) => ({ status: status(i) })) });
  write('run/findings.json', {});
  write('run/screenshots/a.webp', {});
  write('run/captures/a.json', {});
  process.exit(mode === 'nothing' || mode === 'some' ? 1 : 0);
}
if (mode === 'unreadable' && !args[0].startsWith('--')) {
  console.error('Made by another version.');
  process.exit(1);
}
write('report/data/compare.json', { changes: [
  { status: 'new', fails: true }, { status: 'new', accepted: {} }, { status: 'fixed' },
] });
writeFileSync(after('--summary'), '## Akshar: 1 new finding\\n');
process.exit(args.includes('--fail-on') ? 1 : 0);
`;
async function check(env: Record<string, string> = {}) {
  await writeFile(join(temp, 'fake.mjs'), FAKE);
  await writeFile(join(temp, 'calls'), '');
  const command = `node ${join(temp, 'fake.mjs')}`;
  const result = await step('check.ts', { AKSHAR_COMMAND: command, AKSHAR_NAME: 'report', ...env });
  const calls = (await readFile(join(temp, 'calls'), 'utf8')).trim().split('\n');
  return { ...result, calls };
}

test('runs, compares, and keeps the run for the next pull requests', async () => {
  const first = await check({ AKSHAR_ARGS: ' --languages  hi,ta ' });
  const out = join(temp, 'akshar/report');
  const flags = `--config akshar.config.ts --out ${out}`;
  const end = `--summary ${out}/summary.md --fail-on serious`;
  expect(first.calls).toEqual([
    `run ${flags} --fresh --languages hi,ta`,
    `compare ${flags} ${end}`,
  ]);
  expect(first.code).toBe(0);
  expect(first.outputs).toMatchObject({ new: '1', failed: 'findings', report: `${out}/report` });

  const saved = join(temp, 'akshar-earlier/report');
  expect(first.outputs['earlier']).toBe(saved);
  expect(existsSync(join(saved, 'screenshots/a.webp'))).toBe(true);
  expect(existsSync(join(saved, 'captures'))).toBe(false);
  const second = await check({ AKSHAR_FAIL_ON: 'never' });
  expect(second.calls[1]).toBe(`compare ${saved} ${flags} --summary ${out}/summary.md`);
  expect(second.outputs['failed']).toBe('');
});

test('gives the addresses of the site to the summary', async () => {
  const { calls } = await check({ AKSHAR_PAGES_BRANCH: 'gh-pages' });
  expect(calls[1]).toContain('--report-url https://aditya.github.io/shop/akshar/pr-7/report/ ');
  expect(calls[1]).toContain(
    '--pictures-url https://github.com/Aditya/shop/raw/gh-pages/akshar/pr-7/report/data/',
  );
  const own = { AKSHAR_PAGES_BRANCH: 'gh-pages', AKSHAR_PAGES_URL: 'https://shop.example' };
  expect((await check(own)).calls[1]).toContain(
    '--report-url https://shop.example/akshar/pr-7/report/ ',
  );
});

test('goes on without the earlier run when it cannot be read', async () => {
  await check();
  const { calls, log, outputs } = await check({ FAKE: 'unreadable' });
  expect(calls).toHaveLength(3);
  expect(log).toContain('::warning title=Akshar::The earlier run cannot be compared');
  expect(outputs['failed']).toBe('findings');
});

test('says what could not be captured', async () => {
  const some = await check({ FAKE: 'some' });
  expect(some.log).toContain('1 of 2 screens could not be captured.');
  expect(some.outputs['report']).toBeDefined();
  const nothing = await check({ FAKE: 'nothing' });
  expect(nothing.outputs).toEqual({ failed: 'run' });
  expect((await check({ AKSHAR_FAIL_ON: 'bad' })).log).toContain('fail-on: "bad" is not');
});

/** The part of the GitHub API that a comment needs. */
interface Stored {
  id: number;
  body: string;
  user: { type: string };
}
let comments: Stored[] = [];
let allowed = true;
let tokens: (string | undefined)[] = [];
const server = createServer((request, response) => {
  void (async () => {
    tokens.push(request.headers.authorization);
    const send = (status: number, body: unknown) =>
      response.writeHead(status).end(JSON.stringify(body));
    const url = new URL(request.url!, 'http://localhost');
    if (request.method === 'GET') {
      const page = Number(url.searchParams.get('page')) - 1;
      return send(200, comments.slice(page * 100, page * 100 + 100));
    }
    if (!allowed) return send(403, { message: 'Resource not accessible by integration' });
    const { body } = JSON.parse(await textOf(request)) as { body: string };
    if (request.method === 'PATCH') {
      const id = Number(/\/repos\/Aditya\/shop\/issues\/comments\/(\d+)$/.exec(url.pathname)?.[1]);
      const comment = comments.find((item) => item.id === id);
      if (!comment) return send(404, {});
      comment.body = body;
      return send(200, comment);
    }
    if (url.pathname !== '/repos/Aditya/shop/issues/7/comments') return send(404, {});
    comments.push({ id: comments.length + 1, body, user: { type: 'Bot' } });
    return send(201, comments.at(-1));
  })();
});
async function textOf(request: IncomingMessage) {
  let text = '';
  for await (const part of request) text += String(part);
  return text;
}
beforeEach(async () => {
  [comments, allowed, tokens] = [[], true, []];
  await new Promise<void>((done) => server.listen(0, done));
});
afterEach(() => new Promise((done) => server.close(done)));

async function report(text: string | undefined, env: Record<string, string> = {}) {
  const summary = join(temp, 'summary.md');
  if (text !== undefined) await writeFile(summary, text);
  return step('report.ts', {
    ...{ AKSHAR_NAME: 'report', AKSHAR_COMMENT: 'true', GITHUB_TOKEN: 'secret' },
    ...{ GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` },
    ...{ GITHUB_STEP_SUMMARY: join(temp, 'page.md'), AKSHAR_SUMMARY: summary },
    ...env,
  });
}

test('writes one comment and changes it with every push', async () => {
  // A reader can write the marker as well, but the action changes only what it wrote.
  const marker = '<!-- akshar: report -->';
  comments = Array.from({ length: 100 }, (_, index) => ({
    ...{ id: 1000 + index, body: `${marker} hello` },
    user: { type: 'User' },
  }));
  const first = await report('## One', { AKSHAR_FAILED: 'findings' });
  expect(first.code).toBe(1);
  expect(comments).toHaveLength(101);
  expect(comments[100]!.body).toBe(`${marker}\n## One`);
  const second = await report('## Two', { AKSHAR_ARTIFACT_URL: 'https://example.com/zip' });
  expect(second.code).toBe(0);
  expect(comments).toHaveLength(101);
  expect(comments[100]!.body).toContain('[Download the report](https://example.com/zip)');
  // Another report of the same workflow has its own comment.
  await report('## Three', { AKSHAR_NAME: 'other' });
  expect(comments).toHaveLength(102);
  expect(await readFile(join(temp, 'page.md'), 'utf8')).toMatch(/## One[^]*## Two[^]*## Three/);
  expect(new Set(tokens)).toEqual(new Set(['Bearer secret']));
  expect(first.log + second.log).not.toContain('secret');
});

test('does not fail because it may not comment, and leaves a push alone', async () => {
  allowed = false;
  const fork = await report('## One');
  expect(fork.code).toBe(0);
  expect(fork.log).toContain('::warning title=Akshar::There is no comment on the pull request');
  tokens = [];
  await writeFile(join(temp, 'event.json'), '{}');
  await report('## One');
  await report('## One', { AKSHAR_COMMENT: 'false' });
  expect(tokens).toEqual([]);
});

test('says on the pull request that nothing was checked', async () => {
  const { code, log } = await report(undefined, { AKSHAR_FAILED: 'run' });
  expect(code).toBe(1);
  expect(log).toContain('could not check this change');
  expect(comments[0]!.body).toContain('https://github.com/Aditya/shop/actions/runs/42');
});

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
async function pages(text: string, env: Record<string, string> = {}) {
  await mkdir(join(temp, 'report/_assets'), { recursive: true });
  await writeFile(join(temp, 'report/index.html'), text);
  await writeFile(join(temp, 'report/_assets/a.js'), '');
  return step('pages.ts', {
    ...{ AKSHAR_REPORT: join(temp, 'report'), AKSHAR_NAME: 'report', GITHUB_TOKEN: 'secret' },
    ...{ AKSHAR_PAGES_BRANCH: 'gh-pages', GITHUB_SERVER_URL: `file://${temp}/git` },
    ...env,
  });
}

test('puts each report into its folder of the site and keeps the others', async () => {
  const site = join(temp, 'git/Aditya/shop');
  git('init', '--quiet', '--bare', site);
  const commits = () => Number(git('-C', site, 'rev-list', '--count', 'gh-pages'));
  const show = (path: string) => git('-C', site, 'show', `gh-pages:${path}`);
  expect((await pages('one')).log).toContain('The report is in akshar/pr-7/report on the branch');
  expect(show('akshar/pr-7/report/index.html')).toBe('one');
  show('akshar/pr-7/report/_assets/a.js');
  show('.nojekyll');

  await writeFile(join(temp, 'event.json'), '{}');
  await pages('main', { GITHUB_REF_NAME: 'feature/x' });
  expect(show('akshar/feature-x/report/index.html')).toBe('main');
  expect(show('akshar/pr-7/report/index.html')).toBe('one');
  expect(commits()).toBe(2);
  // The same report again needs no commit.
  await pages('main', { GITHUB_REF_NAME: 'feature/x' });
  expect(commits()).toBe(2);
});

test('tries again when another workflow was faster, and warns when it may not push', async () => {
  const site = join(temp, 'git/Aditya/shop');
  git('init', '--quiet', '--bare', site);
  const hook = join(site, 'hooks/pre-receive');
  await writeFile(
    hook,
    `#!/bin/sh\nif [ -e "${temp}/once" ]; then rm "${temp}/once"; exit 1; fi\n`,
  );
  await chmod(hook, 0o755);
  await writeFile(join(temp, 'once'), '');
  expect((await pages('one')).log).toContain('The report is in');
  expect(git('-C', site, 'show', 'gh-pages:akshar/pr-7/report/index.html')).toBe('one');

  await writeFile(hook, '#!/bin/sh\nexit 1\n');
  const refused = await pages('two');
  expect(refused.code).toBe(0);
  expect(refused.log).toContain('::warning title=Akshar::The report could not be pushed');
});

test('installs the browsers that fit the version of Playwright in the CLI', async () => {
  const read = (path: string) => readFile(join(import.meta.dirname, '../..', path), 'utf8');
  const action = parse(await read('action/action.yml')) as { runs: { steps: { run?: string }[] } };
  const { dependencies } = JSON.parse(await read('packages/capture/package.json')) as {
    dependencies: Record<string, string>;
  };
  const install = action.runs.steps.find(({ run }) => run?.includes('playwright@'))!.run;
  expect(install).toContain(`playwright@${dependencies['playwright']} `);
});
