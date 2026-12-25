/** Writes the summary to the page of the workflow and to the pull request, and ends the check. */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { input, pullRequest, warn } from './actions.ts';

interface Comment {
  id: number;
  body?: string | null;
  user?: { type: string } | null;
}

const name = input('AKSHAR_NAME') || 'akshar-report';
const failed = input('AKSHAR_FAILED');
/** Finds the comment again, so that a pull request has one that changes and not one per push. */
const marker = `<!-- akshar: ${name} -->`;
const server = process.env['GITHUB_SERVER_URL'] ?? 'https://github.com';
const repository = process.env['GITHUB_REPOSITORY'] ?? '';
const log = `${server}/${repository}/actions/runs/${process.env['GITHUB_RUN_ID']}`;

function text(): string {
  const file = input('AKSHAR_SUMMARY');
  const written = file && existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (!written) {
    return `## Akshar could not check this change\n\nThe [log of the workflow](${log}) says why.\n`;
  }
  const artifact = input('AKSHAR_ARTIFACT_URL');
  const how = 'unpack it and open it with a file server, for example `npx serve`';
  return artifact ? `${written}\n[Download the report](${artifact}), ${how}.\n` : written;
}

async function api<T>(method: string, path: string, body?: object): Promise<T> {
  const base = process.env['GITHUB_API_URL'] ?? 'https://api.github.com';
  const response = await fetch(`${base}/repos/${repository}/${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${input('GITHUB_TOKEN')}`,
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`);
  return (await response.json()) as T;
}

async function comment(number: number, content: string) {
  const body = `${marker}\n${content}`;
  for (let page = 1; ; page++) {
    const path = `issues/${number}/comments?per_page=100&page=${page}`;
    const comments = await api<Comment[]>('GET', path);
    // Somebody else could write the marker, too.
    const own = comments.find((item) => item.user?.type === 'Bot' && item.body?.startsWith(marker));
    if (own) return api('PATCH', `issues/comments/${own.id}`, { body });
    if (comments.length < 100) return api('POST', `issues/${number}/comments`, { body });
  }
}

const content = text();
const page = process.env['GITHUB_STEP_SUMMARY'];
if (page) appendFileSync(page, content);
const number = pullRequest();
if (input('AKSHAR_COMMENT') === 'true' && number !== undefined) {
  try {
    await comment(number, content);
  } catch (error) {
    // Pull requests from forks may only read. The page of the workflow has the same text.
    const why = error instanceof Error ? error.message : String(error);
    warn(`There is no comment on the pull request (${why}). Does it have "pull-requests: write"?`);
  }
}
if (failed) {
  console.error(
    failed === 'findings'
      ? `There are new findings: ${log}`
      : 'Akshar could not check this change. The step before says why.',
  );
  process.exitCode = 1;
}
