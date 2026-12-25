/**
 * Packs the two public packages, installs them with npm in an empty folder, and uses them there as
 * somebody else would. Needs: pnpm build, then pnpm build:packages.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { root } from './lib';

const folder = mkdtempSync(join(tmpdir(), 'akshar-packages-'));
const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, {
    cwd: folder,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
const write = (file: string, text: string) => writeFileSync(join(folder, file), text);
const check = (what: string, holds: boolean) => {
  if (!holds) throw new Error(`Failed: ${what}`);
  console.log(`ok  ${what}`);
};

const packed = ['script', 'cli'].map((name) => {
  const from = join(root, 'packages', name);
  const answer = execFileSync('pnpm', ['pack', '--json', '--pack-destination', folder], {
    cwd: from,
    encoding: 'utf8',
  });
  return (JSON.parse(answer) as { filename: string }).filename;
});
for (const file of packed) {
  const paths = run('tar', 'tf', file).split('\n');
  check(
    `${basename(file)} has a licence, a README and no source`,
    ['package/LICENSE', 'package/README.md'].every((path) => paths.includes(path)) &&
      !paths.some((path) => /\/(src|test)\//.test(path)),
  );
}

write('package.json', JSON.stringify({ name: 'try', private: true, type: 'module' }));
run(
  'npm',
  'install',
  '--no-audit',
  '--no-fund',
  '--loglevel=error',
  ...packed,
  'typescript@6',
  '@types/node@22',
);

write(
  'script.mjs',
  `import { syllables } from 'akshar-script';
import { readFont } from 'akshar-script/read-font';
import { readFile } from 'node:fs/promises';
const font = await readFont(await readFile(process.argv[2]));
console.log(JSON.stringify([
  syllables('क्षत्रिय').map((part) => part.text),
  font.shape('क्षि', { script: 'Deva', language: 'hi' }).length,
]));`,
);
const devanagari = join(root, 'data/cache/fonts/NotoSansDevanagari-Regular.ttf');
check(
  'the library splits syllables and shapes a text',
  run('node', 'script.mjs', devanagari).trim() === JSON.stringify([['क्ष', 'त्रि', 'य'], 2]),
);

// A page with two bugs in Hindi: the heading is cut off, and the button is not translated.
mkdirSync(join(folder, 'site'));
write(
  'site/index.html',
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>Try</title>
<style>h1 { font: 700 40px/20px "Noto Sans Devanagari", sans-serif; overflow: hidden }</style>
<main><h1>Orders</h1><button>Track this order</button></main>
<script>
const language = new URLSearchParams(location.search).get('lang');
if (language) {
  document.documentElement.lang = language;
  document.querySelector('h1').textContent = 'ऑर्डर की सूची में कुछ नहीं';
}
</script></html>`,
);
write(
  'akshar.config.ts',
  `import { defineConfig } from 'akshar-cli';

export default defineConfig({
  name: 'Try',
  baseURL: 'http://127.0.0.1:4831',
  server: { command: 'node server.mjs' },
  routes: ['/'],
  languages: ['hi'],
  switchLanguage: { by: 'query', name: 'lang' },
});`,
);
write(
  'server.mjs',
  `import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
createServer((_, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end(readFileSync('site/index.html'));
}).listen(4831, '127.0.0.1');`,
);
write(
  'tsconfig.json',
  JSON.stringify({
    compilerOptions: { module: 'nodenext', target: 'esnext', types: ['node'], noEmit: true },
    include: ['akshar.config.ts'],
  }),
);
run('npx', 'tsc', '-p', '.');
check('the types of a config file are right', true);

const said = run('npx', '--no', 'akshar', 'run');
const { findings } = JSON.parse(
  readFileSync(join(folder, '.akshar/report/data/findings.json'), 'utf8'),
) as { findings: { class: string }[] };
const kinds = new Set(findings.map((finding) => finding.class));
if (!kinds.has('clipping') || !kinds.has('untranslated')) console.log(said, findings);
check(
  'the command finds the two bugs of a page and writes a report',
  kinds.has('clipping') &&
    kinds.has('untranslated') &&
    readFileSync(join(folder, '.akshar/report/index.html'), 'utf8').includes('<title>Akshar'),
);
run('npx', '--no', 'akshar', 'run', '--pseudo', '--viewports', 'phone-small');
check('stress text works, too', true);
rmSync(folder, { recursive: true, force: true });
