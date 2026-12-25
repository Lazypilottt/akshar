import { Command, Option } from 'commander';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { captureRun, loadConfig, type ResolvedConfig } from '@akshar/capture';
import { analyseCode, checkRun, codeFile, goneFrom, onlyInCode } from '@akshar/checkers';
import { questionsFor, suggestCss, suggestTranslations } from '@akshar/fixer';
import { STRESS_LANGUAGES } from '@akshar/pseudo';
import { stressText } from '@akshar/pseudo/page';
import { SEVERITIES } from '@akshar/capture/schema';
import { accept, daysFromNow, prune, readBaseline, readChecked, today } from './baseline';
import { compareCommand, type CompareFlags } from './compare';
import { evaluateRun, formatEvaluation } from './eval';
import { buildReport, updateFixes } from './report';
import { version } from '../package.json' with { type: 'json' };

const list = (value: string) => value.split(',').map((item) => item.trim());

interface RunFlags {
  config: string;
  out?: string;
  languages?: string[];
  routes?: string[];
  viewports?: string[];
  engines?: ResolvedConfig['engines'];
  concurrency?: number;
  fresh?: boolean;
  pseudo?: boolean;
}

/** Narrows a config to what the flags ask for, and explains names that do not exist. */
export function applyFlags(config: ResolvedConfig, flags: RunFlags): ResolvedConfig {
  const pick = <T>(
    what: string,
    all: T[],
    wanted: string[] | undefined,
    nameOf: (item: T) => string,
  ) => {
    if (!wanted) return all;
    for (const name of wanted) {
      if (!all.some((item) => nameOf(item) === name)) {
        throw new Error(
          `The config has no ${what} "${name}". It has: ${all.map(nameOf).join(', ')}.`,
        );
      }
    }
    return all.filter((item) => wanted.includes(nameOf(item)));
  };
  const viewports = pick('viewport', config.viewports, flags.viewports, (item) => item.name);
  const kept = (name: string) => viewports.some((viewport) => viewport.name === name);
  return {
    ...config,
    languages: pick('language', config.languages, flags.languages, (code) => code),
    routes: pick('route', config.routes, flags.routes, (route) =>
      typeof route === 'string' ? route : route.path,
    ),
    viewports,
    fontProfiles: config.fontProfiles.filter(({ viewports: only }) => !only || only.some(kept)),
    engines: flags.engines ?? config.engines,
    concurrency: flags.concurrency ?? config.concurrency,
    // A run with stress text does not replace the one with translations.
    out: flags.out ?? (flags.pseudo ? join(config.out, 'pseudo') : config.out),
  };
}

/** Stress text needs an English app and a language that it knows. */
export function checkStress({ languages, sourceLanguage }: ResolvedConfig): void {
  if (sourceLanguage.split('-')[0] !== 'en') {
    throw new Error(
      `Stress text is made from English, but the sourceLanguage is "${sourceLanguage}".`,
    );
  }
  const unknown = languages.filter((language) => !STRESS_LANGUAGES.includes(language));
  if (unknown.length > 0) {
    throw new Error(
      `There is no stress text for ${unknown.join(', ')}. There is for: ${STRESS_LANGUAGES.join(', ')}.`,
    );
  }
}

function progressPrinter() {
  let shown = -1;
  return ({ done, total }: { done: number; total: number }) => {
    if (process.stderr.isTTY) {
      process.stderr.write(`\r${done} of ${total} screens${done === total ? '\n' : ''}`);
    } else if (Math.floor((done / total) * 10) > shown) {
      shown = Math.floor((done / total) * 10);
      console.error(`${done} of ${total} screens`);
    }
  };
}

export function createProgram(): Command {
  const program = new Command('akshar')
    .description('Finds layout and script bugs in web apps that speak Indian languages.')
    .version(version)
    .showHelpAfterError();
  program
    .command('run')
    .description('capture and check every screen in every language, and build the report')
    .option('-c, --config <file>', 'config file', 'akshar.config.ts')
    .option('-o, --out <folder>', 'folder for the results')
    .option('--languages <codes>', 'only these languages, for example hi,ta', list)
    .option('--routes <paths>', 'only these routes, for example /,/cart', list)
    .option('--viewports <names>', 'only these viewports', list)
    .addOption(new Option('--engines <names>', 'chromium, firefox, webkit').argParser(list))
    .option('--concurrency <n>', 'pages open at the same time', Number)
    .option('--pseudo', 'put stress text into the English app, instead of using translations')
    .option('--fresh', 'start again instead of continuing an unfinished run')
    .action(async (flags: RunFlags) => {
      const config = applyFlags(await loadConfig(flags.config), flags);
      if (flags.pseudo) checkStress(config);
      const started = Date.now();
      const run = await captureRun(config, {
        fresh: flags.fresh ?? false,
        ...(flags.pseudo && {
          mode: 'pseudo',
          beforeCapture: stressText(config.allowWords),
        }),
        onProgress: progressPrinter(),
        onNote: (note) => console.error(note),
      });
      const failed = run.screens.filter((screen) => screen.status === 'failed');
      const reasons = Map.groupBy(failed, (screen) => screen.error ?? 'unknown reason');
      for (const [reason, screens] of reasons) {
        const names = screens.slice(0, 3).map((screen) => screen.id);
        const more =
          screens.length > names.length ? ` and ${screens.length - names.length} more` : '';
        console.error(`Failed: ${reason}\n  ${names.join('\n  ')}${more}`);
      }
      console.log(
        `${run.screens.length - failed.length} screens captured in ${((Date.now() - started) / 1000).toFixed(0)} s: ${config.out}/run`,
      );
      const note = (text: string) => console.error(text);
      const folder = join(config.out, 'run');
      if (!flags.pseudo) {
        await writeFile(codeFile(folder), JSON.stringify(await analyseCode(config, note), null, 1));
      }
      const { findings, inCode } = await checkRun(folder, note);
      const counts = SEVERITIES.map(
        (severity) => `${findings.filter((item) => item.severity === severity).length} ${severity}`,
      );
      const total = findings.length === 1 ? '1 finding' : `${findings.length} findings`;
      console.log(findings.length > 0 ? `${total}: ${counts.join(', ')}` : total);
      if (inCode.length > 0) {
        console.log(`${inCode.length} more in the code, which no screen of this run shows`);
      }
      const { css } = await suggestCss(folder, note);
      if (css.length > 0) console.log(`${css.length} can be fixed in the style sheet`);
      await buildReport(folder, join(config.out, 'report'));
      console.log(`Report: ${config.out}/report`);
      if (failed.length > 0) process.exitCode = 1;
    });
  program
    .command('fix')
    .description('ask for shorter translations for what does not fit, and measure them')
    .option('-c, --config <file>', 'config file', 'akshar.config.ts')
    .option('-o, --out <folder>', 'folder with the results of "akshar run"')
    .option('--show', 'print what would be sent, and send nothing')
    .action(async (flags: { config: string; out?: string; show?: boolean }) => {
      const { fixer, ...config } = await loadConfig(flags.config);
      const out = flags.out ? resolve(flags.out) : config.out;
      const folder = join(out, 'run');
      const onNote = (note: string) => console.error(note);
      if (flags.show) {
        const questions = await questionsFor(folder, fixer ?? { provider: 'claude' }, onNote);
        console.log(JSON.stringify(questions, null, 2));
        console.error(`${questions.length} texts would be sent. Nothing was sent.`);
        return;
      }
      if (!fixer) {
        throw new Error(
          'The config has no "fixer", so nobody is asked for translations. "akshar fix --show" prints what would be sent.',
        );
      }
      const { translations, provider } = await suggestTranslations(folder, fixer, {
        onNote,
        onProgress: (done, total) => console.error(`${done} of ${total} texts`),
      });
      for (const { language, key, current, size, candidates } of translations) {
        console.log(
          `${language} ${key}: “${current}”, ${size.need.toFixed()} of ${size.room.toFixed()} ${size.unit}`,
        );
        for (const { text, size, meaning, back } of candidates) {
          console.log(
            `  “${text}”, ${size.need.toFixed()} ${size.unit}, ${meaning} meaning: “${back}”`,
          );
        }
        if (candidates.length === 0) console.log('  nothing that fits');
      }
      const helped = translations.filter(({ candidates }) => candidates.length > 0).length;
      console.log(
        `${helped} of ${translations.length} texts have a shorter translation that fits, from ${provider!.name}. Let someone who reads the language choose.`,
      );
      if (await updateFixes(folder, join(out, 'report'))) console.log(`Report: ${out}/report`);
    });
  program
    .command('strings')
    .description('find sentences glued together in the code, and counts without a plural')
    .option('-c, --config <file>', 'config file', 'akshar.config.ts')
    .action(async (flags: { config: string }) => {
      const config = await loadConfig(flags.config);
      if (config.code.length === 0 && !config.messages) {
        throw new Error('The config names neither the source code ("code") nor "messages".');
      }
      const { problems } = await analyseCode(config, (note) => console.error(note));
      const findings = onlyInCode(problems);
      for (const { code, severity, title, cause, fix } of findings) {
        console.log(`${code.file}:${code.line}  ${severity}\n  ${title}\n  ${cause}\n  ${fix}\n`);
      }
      console.log(findings.length === 1 ? '1 finding' : `${findings.length} findings`);
      if (findings.length > 0) process.exitCode = 1;
    });
  program
    .command('report')
    .description('build the static report for a run')
    .option('--run <folder>', 'folder of the run', '.akshar/run')
    .option('-o, --out <folder>', 'folder for the report', '.akshar/report')
    .action(async (flags: { run: string; out: string }) => {
      await buildReport(resolve(flags.run), resolve(flags.out));
      console.log(`Report: ${resolve(flags.out)}`);
    });
  program
    .command('eval')
    .description('score a run against a list of planted bugs')
    .requiredOption('--planted <file>', 'list of planted bugs')
    .option('--run <folder>', 'folder of the run', '.akshar/run')
    .option('--require <percent>', 'fail when recall or precision is lower', Number)
    .action(async (flags: { planted: string; run: string; require?: number }) => {
      const results = await evaluateRun(resolve(flags.run), resolve(flags.planted));
      for (const { engine, evaluation } of results) {
        if (results.length > 1) console.log(`\n## ${engine}\n`);
        console.log(formatEvaluation(evaluation));
        const { recall = 1, precision = 1 } = evaluation.total;
        if (Math.min(recall, precision) * 100 < (flags.require ?? 0)) process.exitCode = 1;
      }
    });
  program
    .command('compare')
    .description('compare the last run with an earlier one: new, fixed and unchanged findings')
    .argument('[earlier]', 'folder of the earlier run; the one before the last run if left out')
    .option('-c, --config <file>', 'config file', 'akshar.config.ts')
    .option('-o, --out <folder>', 'folder with the results of "akshar run"')
    .option('--baseline <file>', 'file with accepted findings, in place of the one in the config')
    .addOption(
      new Option(
        '--fail-on <severity>',
        'end with an error when a finding that is new and not accepted is this bad or worse',
      ).choices(SEVERITIES),
    )
    .option('--summary <file>', 'write a summary in Markdown, for a comment on a pull request')
    .option('--report-url <url>', 'address where the report will be, for links in the summary')
    .option('--pictures-url <url>', 'address of the "data" folder of the report, for its pictures')
    .action(async (earlier: string | undefined, flags: CompareFlags) => {
      const config = await loadConfig(flags.config);
      const out = flags.out ? resolve(flags.out) : config.out;
      const accepted = flags.baseline ? resolve(flags.baseline) : config.baseline;
      if (await compareCommand(earlier && resolve(earlier), out, accepted, flags)) {
        process.exitCode = 1;
      }
    });
  const baseline = program
    .command('baseline')
    .description('accept known findings for a while, with a reason');
  interface Folders {
    config: string;
    out?: string;
    baseline?: string;
  }
  const withFolders = (command: Command) =>
    command
      .option('-c, --config <file>', 'config file', 'akshar.config.ts')
      .option('-o, --out <folder>', 'folder with the results of "akshar run"')
      .option(
        '--baseline <file>',
        'file with accepted findings, in place of the one in the config',
      );
  const foldersOf = async (flags: Folders) => {
    const config = await loadConfig(flags.config);
    const run = join(flags.out ? resolve(flags.out) : config.out, 'run');
    return { file: flags.baseline ? resolve(flags.baseline) : config.baseline, run };
  };
  withFolders(baseline.command('accept'))
    .description('accept findings of the last run')
    .argument('[ids...]', 'ids of the findings, as "akshar compare" and the report show them')
    .option('--all', 'every finding of the last run')
    .requiredOption('-r, --reason <text>', 'why this is fine for now')
    .option('--until <day>', 'the last day, for example 2027-01-31; 90 days from now if left out')
    .action(
      async (ids: string[], flags: Folders & { all?: boolean; reason: string; until?: string }) => {
        if (ids.length === 0 && !flags.all) throw new Error('Name findings by their id, or --all.');
        const { file, run } = await foldersOf(flags);
        const until = flags.until ?? daysFromNow(90);
        const wanted = { ids: flags.all ? ('all' as const) : ids, reason: flags.reason, until };
        const added = await accept(file, run, wanted);
        for (const { id, title } of added) console.log(`${id}  ${title}`);
        console.log(`${added.length} accepted until ${until}: ${file}`);
      },
    );
  withFolders(baseline.command('list'))
    .description('print the accepted findings')
    .action(async (flags: Folders) => {
      const { file, run } = await foldersOf(flags);
      const accepted = await readBaseline(file);
      const checked = await readChecked(run).catch(() => undefined);
      const gone = new Set(checked && goneFrom(checked, accepted).map(({ id }) => id));
      for (const { id, title, reason, until } of accepted) {
        const state = gone.has(id)
          ? 'not in the last run any more'
          : `${until < today() ? 'was accepted' : 'accepted'} until ${until}`;
        console.log(`${id}  ${title}\n  ${state}: ${reason}`);
      }
      console.log(`${accepted.length} accepted in ${file}`);
    });
  withFolders(baseline.command('prune'))
    .description('take out accepted findings that the last run does not have any more')
    .action(async (flags: Folders) => {
      const { file, run } = await foldersOf(flags);
      const gone = await prune(file, run);
      for (const { id, title } of gone) console.log(`${id}  ${title}`);
      console.log(`${gone.length} taken out of ${file}`);
    });
  return program;
}
