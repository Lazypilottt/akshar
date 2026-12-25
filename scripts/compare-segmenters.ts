/**
 * Measures where the Intl.Segmenter of each browser differs from Akshar's syllables, and writes
 * the table in docs/segmentation.md. Needs all three browsers of Playwright.
 *
 *   pnpm exec tsx scripts/compare-segmenters.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright';
import { format, resolveConfig } from 'prettier';
import { LANGUAGES, syllables, words } from '../packages/script/src/index';
import { readCache } from './lib';

const DOC = 'docs/segmentation.md';
const SCRIPT_NAMES: Record<string, string> = {
  Beng: 'Bengali',
  Orya: 'Odia',
  Arab: 'Arabic (Urdu)',
};

const byScript = new Map<string, { name: string; words: Set<string> }>();
for (const { code, script, font } of LANGUAGES) {
  const name = SCRIPT_NAMES[script] ?? font.replace('Noto Sans ', '');
  const entry = byScript.get(script) ?? { name, words: new Set<string>() };
  byScript.set(script, entry);
  const messages = JSON.parse(readCache(`corpus/mediawiki/${code}.json`)) as object;
  for (const text of Object.values(messages)) {
    if (typeof text !== 'string') continue;
    for (const word of words(text)) if (word.script === script) entry.words.add(word.text);
  }
}
const scripts = [...byScript.values()].map((entry) => ({ ...entry, words: [...entry.words] }));
const mine = scripts.map((script) =>
  script.words.map((word) => syllables(word).map(({ text }) => text)),
);

const engines = await Promise.all(
  Object.entries({ Chromium: chromium, Firefox: firefox, WebKit: webkit }).map(
    async ([name, type]) => {
      const browser = await type.launch();
      const page = await browser.newPage();
      const results = await page.evaluate(
        (lists) => {
          const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
          return lists.map((list) =>
            list.map((word) => Array.from(segmenter.segment(word), ({ segment }) => segment)),
          );
        },
        scripts.map((script) => script.words),
      );
      const version = browser.version();
      await browser.close();
      return { name: `${name} ${version.split('.')[0]}`, results };
    },
  ),
);

const show = (parts: string[]) =>
  parts.join(' · ').replaceAll('\u200c', '<ZWNJ>').replaceAll('\u200d', '<ZWJ>');
const rows = scripts.map((script, s) => {
  const counts = engines.map(({ results }) => {
    const differs = results[s]!.filter((parts, w) => parts.join('|') !== mine[s]![w]!.join('|'));
    const share = (differs.length / script.words.length) * 100;
    return differs.length === 0 ? 'none' : `${differs.length} (${share.toFixed(1)} %)`;
  });
  // The shortest word shows the difference best.
  const examples = script.words
    .map((word, w) => ({ word, mine: mine[s]![w]!, theirs: engines[0]!.results[s]![w]! }))
    .filter((example) => example.mine.join('|') !== example.theirs.join('|'))
    .sort((a, b) => a.word.length - b.word.length || (a.word < b.word ? -1 : 1));
  const example = examples.find(({ mine }) => mine.length > 1) ?? examples[0];
  const cells = example ? [show(example.theirs), show(example.mine)] : ['', ''];
  return [script.name, String(script.words.length), ...counts, ...cells];
});
const head = ['Script', 'Words', ...engines.map(({ name }) => name), 'Browser', 'Akshar'];
const table = [head, head.map((_, i) => (i > 0 && i < 5 ? '--:' : '---')), ...rows]
  .map((cells) => `| ${cells.join(' | ')} |`)
  .join('\n');
const marked = /(<!-- table -->\n)[\s\S]*?(<!-- end -->)/;
const old = readFileSync(DOC, 'utf8');
if (!marked.test(old)) throw new Error(`${DOC} has no place for the table.`);
const doc = old.replace(marked, (_, start, end) => `${start}\n${table}\n\n${end}`);
writeFileSync(DOC, await format(doc, { ...(await resolveConfig(DOC)), parser: 'markdown' }));
console.log(table);
