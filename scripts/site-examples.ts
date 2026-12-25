/**
 * Makes the examples of the docs site from real runs of the demo shop, once with its planted bugs
 * and once without them: tsx scripts/site-examples.ts [--reuse]
 * Both builds of the shop have to be there. With --reuse the runs of the last time are used.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Capture, CssFix, Finding, Run } from '@akshar/capture/schema';
import { format } from 'prettier';
import sharp from 'sharp';
import { root } from './lib';

const SHOP = join(root, 'apps/bugbazaar');
const RUNS = join(SHOP, '.akshar/site');
const OUT = join(root, 'apps/docs/src/examples');
/** The smallest phone and its width, which every picture shows in full. */
const PHONE = 'phone-small';
const WIDTH = 360;
const MARGIN = 28;
const MIN_HEIGHT = 112;

/** The planted bugs to show, best first: language and message key, for each kind of bug. */
const SHOWN: Record<Finding['class'], string[]> = {
  overflow: ['hi profile.signOut', 'ta order.help', 'te cart.remove'],
  clipping: ['te search.title', 'mr done.title', 'ta home.title'],
  shaping: ['hi p.cabinet.text', 'bn orders.title', 'ur orders.title'],
  'missing-glyphs': ['kn profile.addresses', 'or cart.title', 'hi home.offerTitle'],
  'cut-syllable': ['hi p.brooch.name', 'ml p.brooch.name', 'ur settings.notifications'],
  'broken-syllable': ['hi settings.offers', 'ta p.scarf.text', 'or p.honey.text'],
  untranslated: ['as checkout.cod', 'gu done.continue', 'ta profile.edit'],
  format: ['hi price.cabinet', 'gu price.total', 'pa orders.placed'],
  concatenated: ['hi cart.savings', 'bn product.delivery', 'kn order.title'],
  'length-risk': ['ta search.sort', 'ml orders.view', 'hi profile.edit'],
};

const json = <T>(...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf8')) as T;

function capture(build: string, folder: string, ...flags: string[]) {
  const args = ['-s', 'akshar', 'run', '-c', join(SHOP, 'akshar.config.ts'), '--fresh', ...flags];
  execFileSync('pnpm', [...args, '--out', join(RUNS, folder)], {
    cwd: root,
    env: { ...process.env, SHOP_BUILD: build },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

if (!process.argv.includes('--reuse')) {
  for (const [build, folder] of [
    ['dist', 'broken'],
    ['dist-fixed', 'fixed'],
  ] as const) {
    capture(build, folder);
    capture(build, `${folder}-pseudo`, '--pseudo');
  }
}

rmSync(join(OUT, 'pictures'), { recursive: true, force: true });
mkdirSync(join(OUT, 'pictures'), { recursive: true });

const examples = [];
for (const [kind, shown] of Object.entries(SHOWN)) {
  const run = kind === 'length-risk' ? '-pseudo/run' : '/run';
  const [broken, fixed] = [join(RUNS, `broken${run}`), join(RUNS, `fixed${run}`)];
  const { findings } = json<{ findings: Finding[] }>(broken, 'findings.json');
  const { css } = json<{ css: CssFix[] }>(broken, 'fixes.json');
  for (const item of shown) {
    const [language, key] = item.split(' ');
    const finding = findings.find(
      (one) => one.class === kind && one.language === language && one.key === key,
    );
    if (!finding) throw new Error(`The run has no finding of the kind ${kind} for ${item}.`);
    const { screen, area } = finding.occurrences.find((place) =>
      place.screen.includes(`--${PHONE}--`),
    )!;
    // The same place in the shop without bugs, where other things on the page may have moved.
    const right = json<Capture>(fixed, 'captures', `${screen}.json`).texts.find(
      (text) => text.key === key && text.selector === finding.selector,
    );
    if (!right) throw new Error(`The shop without bugs has no text for ${item}.`);
    const height = Math.round(
      Math.max(MIN_HEIGHT, 2 * MARGIN + Math.max(area.height, right.box.height)),
    );
    const cut = async (folder: string, rect: { y: number; height: number }, name: string) => {
      const file = json<Run>(folder, 'run.json').screens.find(({ id }) => id === screen)!;
      const picture = sharp(join(folder, 'screenshots', `${screen}.webp`));
      const scale = (await picture.metadata()).width / WIDTH;
      const middle = rect.y + rect.height / 2;
      const top = Math.max(0, Math.min(file.height - height, Math.round(middle - height / 2)));
      await picture
        .extract({ left: 0, top: top * scale, width: WIDTH * scale, height: height * scale })
        .webp({ quality: 90, effort: 6 })
        .toFile(join(OUT, 'pictures', name));
      return top;
    };
    const name = `${kind}-${language}`;
    const top = await cut(broken, area, `${name}-broken.webp`);
    await cut(fixed, right.box, `${name}-fixed.webp`);
    const { occurrences: _, ...rest } = finding;
    examples.push({
      name,
      ...{ ...rest, screen, width: WIDTH, height },
      area: { ...area, y: area.y - top },
      css: css.find((fix) => fix.finding === finding.id),
    });
  }
}
const file = join(OUT, 'examples.json');
writeFileSync(file, await format(JSON.stringify(examples), { parser: 'json' }));
console.log(`${examples.length} examples in ${OUT}`);
