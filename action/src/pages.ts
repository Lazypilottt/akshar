/** Puts the report into its folder on the branch of GitHub Pages, as one more commit. */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { input, pagesFolder, warn } from './actions.ts';

const ATTEMPTS = 4;
const branch = input('AKSHAR_PAGES_BRANCH');
const folder = pagesFolder(input('AKSHAR_NAME'));
const server = process.env['GITHUB_SERVER_URL'] ?? 'https://github.com';
const remote = `${server}/${process.env['GITHUB_REPOSITORY']}`;
const site = mkdtempSync(join(process.env['RUNNER_TEMP'] ?? tmpdir(), 'akshar-pages-'));

// The token goes into the environment of git, where neither the log nor a process list shows it.
const token = input('GITHUB_TOKEN');
const secret = Buffer.from(`x-access-token:${token}`).toString('base64');
const env = {
  ...process.env,
  ...(token && {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: `http.${server}/.extraheader`,
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${secret}`,
  }),
};
const git = (...args: string[]) =>
  execFileSync('git', args, {
    cwd: site,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const works = (...args: string[]) => {
  try {
    git(...args);
    return true;
  } catch {
    return false;
  }
};

function publish(): boolean {
  git('init', '--quiet');
  git('remote', 'add', 'origin', remote);
  git('config', 'user.name', 'github-actions[bot]');
  git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    // Another workflow may have pushed in between, so every attempt starts from what is there.
    const exists = works('fetch', '--depth', '1', 'origin', `refs/heads/${branch}`);
    if (exists) {
      git('checkout', '--quiet', '--force', '--detach', 'FETCH_HEAD');
    } else if (attempt === 1) {
      git('checkout', '--quiet', '--orphan', branch);
      // Without this file, Pages leaves out folders that start with an underscore.
      writeFileSync(join(site, '.nojekyll'), '');
    }
    rmSync(join(site, folder), { recursive: true, force: true });
    mkdirSync(join(site, folder), { recursive: true });
    cpSync(input('AKSHAR_REPORT'), join(site, folder), { recursive: true });
    git('add', '--all', '--force', '.');
    if (!works('diff', '--cached', '--quiet')) {
      git('commit', '--quiet', '--message', `Update the Akshar report in ${folder}`);
    } else if (exists) {
      return true;
    }
    if (works('push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`)) return true;
  }
  return false;
}

try {
  if (publish()) console.log(`The report is in ${folder} on the branch ${branch}.`);
  else {
    warn(`The report could not be pushed to ${branch}. The workflow needs "contents: write".`);
  }
} finally {
  rmSync(site, { recursive: true, force: true });
}
