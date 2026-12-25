/**
 * Counts, per language, for how many texts that are too wide there is a shorter one that fits, and
 * for how many a fluent reader chose one in the report ("Download the patch" in the Inspector).
 *
 *   tsx scripts/accepted-fixes.ts <run folder> <patch.json>...
 *
 * A patch covers the languages it names. Give --read hi,ta for readers who accepted nothing.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { findings, fixes, patch } from '@akshar/capture/schema';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { read: { type: 'string', default: '' } },
});
const [folder, ...files] = positionals;
if (!folder) throw new Error('Name the folder of a run.');
const load = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, 'utf8'));

const { translations } = fixes.parse(await load(join(folder, 'fixes.json')));
const wide = findings
  .parse(await load(join(folder, 'findings.json')))
  .findings.filter((finding) => finding.class === 'overflow');
const accepted = (await Promise.all(files.map(load))).flatMap((file) => patch.parse(file).changes);
const read = new Set([
  ...values.read.split(',').filter(Boolean),
  ...accepted.map((c) => c.language),
]);

console.log('| Language | Too wide | Shorter text fits | Accepted by a reader |');
console.log('| --- | ---: | ---: | ---: |');
for (const language of [...new Set(wide.map((finding) => finding.language))].toSorted()) {
  const own = translations.filter((fix) => fix.language === language);
  const fitting = own.filter((fix) => fix.candidates.length > 0).length;
  const chosen = accepted.filter(
    (change) =>
      change.language === language &&
      own.some(
        ({ key, candidates }) =>
          key === change.key && candidates.some(({ text }) => text === change.to),
      ),
  ).length;
  const count = wide.filter((finding) => finding.language === language).length;
  console.log(
    `| ${language} | ${count} | ${fitting} | ${read.has(language) ? chosen : 'not read yet'} |`,
  );
}
