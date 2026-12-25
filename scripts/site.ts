/**
 * Puts the public site together in apps/docs/dist: the pages, and the report of the demo shop under
 * /demo/. The report has to be there already: pnpm akshar run -c apps/bugbazaar/akshar.config.ts
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib';

const report = join(root, 'apps/bugbazaar/.akshar/report');
if (!existsSync(join(report, 'index.html')))
  throw new Error(`There is no report in ${report}. Run "akshar run" on the demo shop first.`);

execFileSync('pnpm', ['build:docs'], { cwd: root, stdio: 'inherit' });

const demo = join(root, 'apps/docs/dist/demo');
rmSync(demo, { recursive: true, force: true });
cpSync(report, demo, { recursive: true });

/** The pages link to findings in the report, so each of these has to be in it. */
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as unknown;
const examples = read(join(root, 'apps/docs/src/examples/examples.json')) as {
  id: string;
  name: string;
  class: string;
}[];
const { findings } = read(join(demo, 'data/findings.json')) as { findings: { id: string }[] };
const ids = new Set(findings.map(({ id }) => id));
// Stress text is another run, which is not a part of the demo.
const lost = examples.filter((example) => example.class !== 'length-risk' && !ids.has(example.id));
if (lost.length > 0)
  throw new Error(
    `The report has no finding for ${lost.map(({ name }) => name).join(', ')}. ` +
      'Run "tsx scripts/site-examples.ts" and look at the pictures.',
  );
console.log(`The site is in apps/docs/dist, with ${findings.length} findings in the demo report.`);
