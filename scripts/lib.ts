import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const readCache = (path: string) => readFileSync(join(root, 'data/cache', path), 'utf8');

/** Writes a generated file, or with --check fails when the committed copy is out of date. */
export function emit(path: string, content: string): void {
  const target = join(root, path);
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== content) {
      console.error(`${path} is out of date. Run "pnpm gen".`);
      process.exitCode = 1;
      return;
    }
    console.log(`${path} is up to date.`);
    return;
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  console.log(`Wrote ${path} (${(content.length / 1024).toFixed(1)} KB).`);
}

/** Current commit, for reports that need to say what they were built from. */
export const gitHead = () =>
  execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
