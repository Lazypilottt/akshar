/** What every step of the action needs. No dependencies, because nothing is installed for it. */
import { appendFileSync, readFileSync } from 'node:fs';

export const input = (name: string) => process.env[name]?.trim() ?? '';

/** One line in the log that GitHub also shows on the page of the workflow. */
export const warn = (text: string) =>
  console.log(`::warning title=Akshar::${text.replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);

/** Gives a value to the next steps. */
export function output(name: string, value: string | number) {
  const file = process.env['GITHUB_OUTPUT'];
  if (file) appendFileSync(file, `${name}=${value}\n`);
}

interface PullRequestEvent {
  pull_request?: { number: number };
}
/** The number of the pull request, or nothing for a push or a schedule. */
export function pullRequest(): number | undefined {
  const file = process.env['GITHUB_EVENT_PATH'];
  if (!file) return undefined;
  const event = JSON.parse(readFileSync(file, 'utf8')) as PullRequestEvent;
  return event.pull_request?.number;
}

/** Where the report stands on the site: a folder for each pull request and each branch. */
export function pagesFolder(name: string): string {
  const number = pullRequest();
  const branch = (process.env['GITHUB_REF_NAME'] ?? 'main').replace(/[^\w.-]+/g, '-');
  const place = number === undefined ? branch : `pr-${number}`;
  return `akshar/${place}/${name.replace(/[^\w.-]+/g, '-')}`;
}
