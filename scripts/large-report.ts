/**
 * Makes a report with 2,002 pictures on the wall out of the sample report, to measure how fast the
 * wall is: tsx scripts/large-report.ts <run folder> <report folder>
 * The pictures are real, but many are the same. Each has its own file, so that the browser has to
 * load, decode and draw every one of them.
 */
import { cp, link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { stripName, THUMBNAIL_WIDTHS, WIDEST_IN_ROWS } from '@akshar/capture/kinds';
import type { Findings, Run, Screen } from '@akshar/capture/schema';
import { LANGUAGES } from '@akshar/script';
import { buildReport } from '../packages/cli/src/report';

const PICTURES = 2000;
const [from = '', out = ''] = process.argv.slice(2).map((path) => resolve(path));
const read = async <T>(file: string) => JSON.parse(await readFile(join(from, file), 'utf8')) as T;
const run = await read<Run>('run.json');
const { findings, ...rest } = await read<Findings>('findings.json');

// One variant of every screen, in all languages. Languages that the sample does not have borrow
// their pictures from those that it has.
const [first] = run.screens;
const same = (screen: Screen) =>
  screen.viewport === first!.viewport &&
  screen.engine === first!.engine &&
  screen.fonts === first!.fonts;
const captured = run.languages;
const lender = (code: string, index: number) =>
  captured.includes(code) ? code : captured[index % captured.length]!;
const languages = LANGUAGES.map(({ code }) => code);
const rename = (screen: Screen, route: string, language: string): Screen => ({
  ...{ ...screen, route, language },
  id: [route, language, screen.viewport, screen.engine, screen.fonts].join('--'),
});
const base: Screen[] = [];
const baseFindings: Findings['findings'] = [];
for (const screen of run.screens.filter(same)) {
  if (screen.language === run.sourceLanguage) base.push(screen);
  languages.forEach((code, index) => {
    if (lender(code, index) !== screen.language) return;
    const copy = rename(screen, screen.route, code);
    base.push(copy);
    for (const finding of findings) {
      const places = finding.occurrences.filter((place) => place.screen === screen.id);
      if (places.length === 0) continue;
      const occurrences = places.map((place) => ({ ...place, screen: copy.id }));
      baseFindings.push({ ...finding, id: `${finding.id}-${code}`, language: code, occurrences });
    }
  });
}

// The report of these few screens has all the files. The rest are links to them.
const work = `${out}-run`;
await rm(work, { recursive: true, force: true });
await mkdir(work, { recursive: true });
for (const part of ['captures', 'screenshots']) {
  await cp(join(from, part), join(work, part), { recursive: true });
}
const small: Run = { ...run, languages, screens: base };
await writeFile(join(work, 'run.json'), JSON.stringify(small));
await writeFile(join(work, 'findings.json'), JSON.stringify({ ...rest, findings: baseFindings }));
await buildReport(work, out);
await rm(work, { recursive: true });

const inRows = THUMBNAIL_WIDTHS.filter((width) => width <= WIDEST_IN_ROWS);
const single = THUMBNAIL_WIDTHS.filter((width) => width > WIDEST_IN_ROWS);
const data = join(out, 'data');
const routes = [...run.routes];
const screens = [...base];
const all = [...baseFindings];
for (let copy = 2; screens.length < PICTURES; copy++) {
  for (const route of run.routes) {
    if (screens.length >= PICTURES) break;
    const id = `${route.id}-${copy}`;
    routes.push({ ...route, id, name: `${route.name} ${copy}` });
    const row = base.filter((screen) => screen.route === route.id);
    for (const width of inRows) {
      const name = stripName(row[0]!);
      const folder = join(data, 'thumbs', String(width));
      await link(join(folder, `${name}.webp`), join(folder, `${name.replace(route.id, id)}.webp`));
    }
    for (const screen of row) {
      const next = rename(screen, id, screen.language);
      for (const width of single) {
        const folder = join(data, 'thumbs', String(width));
        await link(join(folder, `${screen.id}.webp`), join(folder, `${next.id}.webp`));
      }
      screens.push(next);
      for (const finding of baseFindings) {
        const places = finding.occurrences.filter((place) => place.screen === screen.id);
        if (places.length === 0) continue;
        const occurrences = places.map((place) => ({ ...place, screen: next.id }));
        all.push({ ...finding, id: `${finding.id}-${copy}`, route: id, occurrences });
      }
    }
  }
}
await writeFile(join(data, 'run.json'), JSON.stringify({ ...small, routes, screens }));
await writeFile(join(data, 'findings.json'), JSON.stringify({ ...rest, findings: all }));
console.log(`${screens.length} pictures, ${all.length} findings: ${out}`);
