/**
 * Tries out what Akshar suggests: changes the app in the browser, captures every screen again, and
 * counts the findings that are gone and those that are new.
 *
 *   tsx scripts/check-fixes.ts css|texts <config> <run-folder> <out-folder>
 *
 * "css" adds all suggested rules at once. "texts" shows the best shorter translation of each text
 * that "akshar fix" found one for.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { captureRun, inPage, loadConfig } from '@akshar/capture';
import type { Fixes } from '@akshar/capture/schema';
import { checkRun } from '@akshar/checkers';
import { CheckedRun, printRule } from '@akshar/fixer';
import { stressText } from '@akshar/pseudo/page';

const [what, configFile, before, out] = process.argv.slice(2);
if ((what !== 'css' && what !== 'texts') || !configFile || !before || !out) {
  throw new Error('Usage: check-fixes css|texts <config> <run> <out>');
}

const { css, translations } = JSON.parse(
  await readFile(join(before, 'fixes.json'), 'utf8'),
) as Fixes;
const { findings, run } = await CheckedRun.open(before);

// The shop plants its mistakes in style attributes, and in stress mode in rules that are
// !important themselves. Only a rule with a stronger selector overrides both.
const sheet = css
  .flatMap((fix) => fix.rules)
  .map((rule) =>
    printRule({ ...rule, selector: `:root:root:root ${rule.selector}` }).replaceAll(
      ';\n',
      ' !important;\n',
    ),
  )
  .join('\n');
const shorter = translations.filter(({ candidates }) => candidates.length > 0);

const config = { ...(await loadConfig(configFile)), out, languages: run.languages };
const stress = run.mode === 'pseudo' ? stressText(config.allowWords) : undefined;
async function change(page: Page, language: string) {
  await stress?.(page, language);
  if (what === 'css') await page.addStyleTag({ content: sheet });
  else {
    const texts = shorter.flatMap(({ key, candidates, ...fix }) =>
      fix.language === language ? [{ key, text: candidates[0]!.text }] : [],
    );
    const attribute = config.keyAttribute!;
    await page.evaluate(
      inPage(
        ({ texts, attribute }: { texts: { key: string; text: string }[]; attribute: string }) => {
          for (const { key, text } of texts) {
            const places = document.querySelectorAll(`[${attribute}="${key}"]`);
            for (const element of places) element.textContent = text;
          }
        },
        { texts, attribute },
      ),
    );
  }
}
await captureRun(
  {
    ...config,
    viewports: config.viewports.filter(({ name }) => run.viewports.some((v) => v.name === name)),
    engines: run.engines.map(({ name }) => name),
  },
  { fresh: true, mode: run.mode, beforeCapture: change },
);
const after = (await checkRun(join(out, 'run'))).findings;

const left = new Set(after.map(({ id }) => id));
const known = new Set(findings.map(({ id }) => id));
const fixable = new Set(
  what === 'css' ? css.map((fix) => fix.finding) : shorter.flatMap((fix) => fix.findings),
);
const line = ({ id, language, route, key, title }: (typeof findings)[number]) =>
  `  ${id}  ${language}  ${route}  ${key ?? ''}  ${title}`;
const kinds = Map.groupBy(
  findings.filter(({ id }) => fixable.has(id)),
  (finding) => finding.class,
);
for (const [kind, list] of kinds) {
  const gone = list.filter(({ id }) => !left.has(id)).length;
  console.log(`${kind}: ${gone} of ${list.length} fixed`);
}
const still = findings.filter(({ id }) => fixable.has(id) && left.has(id));
console.log(`Still there: ${still.length}`, ['', ...still.map(line)].join('\n'));
const fresh = after.filter(({ id }) => !known.has(id));
console.log(`New: ${fresh.length}`, ['', ...fresh.map(line)].join('\n'));
