import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  NoAnswer,
  readCapture,
  readRun,
  type FixerConfig,
  type ShortenTask,
} from '@akshar/capture';
import {
  SCHEMA_VERSION,
  type Capture,
  type Finding,
  type Findings,
  type Fixes,
  type Run,
  type TranslationFix,
} from '@akshar/capture/schema';
import { FontShelf } from '@akshar/checkers';
import { claude } from './claude';
import { cssFix, type Place } from './css';
import { jobsOf, shorten, type Job } from './shorten';

/** A checked run, with the captures that its findings point to. */
export class CheckedRun {
  readonly #captures = new Map<string, Capture>();
  readonly #screens: Map<string, Run['screens'][number]>;

  private constructor(
    readonly folder: string,
    readonly run: Run,
    readonly findings: Finding[],
    readonly fonts: FontShelf,
  ) {
    this.#screens = new Map(run.screens.map((screen) => [screen.id, screen]));
  }

  static async open(folder: string, onNote?: (note: string) => void): Promise<CheckedRun> {
    const run = await readRun(folder);
    const text = await readFile(join(folder, 'findings.json'), 'utf8').catch(() => {
      throw new Error(`There are no findings in ${folder}. Start with "akshar run".`);
    });
    const { findings } = JSON.parse(text) as Findings;
    return new CheckedRun(folder, run, findings, new FontShelf(folder, run.systemFonts, onNote));
  }

  /** Every place where a finding shows, with its fonts ready to measure. */
  async places(finding: Finding): Promise<Place[]> {
    const places: Place[] = [];
    for (const { screen: id, text, message } of finding.occurrences) {
      const screen = this.#screens.get(id)!;
      let capture = this.#captures.get(id);
      if (!capture) {
        capture = await readCapture(this.folder, screen);
        await this.fonts.prepare(capture);
        this.#captures.set(id, capture);
      }
      places.push({ text: capture.texts[text]!, capture, engine: screen.engine, message });
    }
    return places;
  }
}

const fixesFile = (folder: string) => join(folder, 'fixes.json');
const write = (folder: string, fixes: Fixes) =>
  writeFile(fixesFile(folder), `${JSON.stringify(fixes, null, 1)}\n`);

/** Writes the rules for the style sheet to fixes.json. Nothing leaves this machine. */
export async function suggestCss(folder: string, onNote?: (note: string) => void): Promise<Fixes> {
  const checked = await CheckedRun.open(folder, onNote);
  const css: Fixes['css'] = [];
  for (const finding of checked.findings) {
    const fix = cssFix(finding, await checked.places(finding), (...args) =>
      checked.fonts.typeset(...args),
    );
    if (fix) css.push(fix);
  }
  const fixes: Fixes = { schemaVersion: SCHEMA_VERSION, css, translations: [] };
  await write(folder, fixes);
  return fixes;
}

/** The CSS of an earlier step, or nothing when the run was made before there was any. */
async function readFixes(folder: string): Promise<Fixes> {
  const text = await readFile(fixesFile(folder), 'utf8').catch(() => undefined);
  if (text === undefined) return suggestCss(folder);
  return JSON.parse(text) as Fixes;
}

const PARALLEL = 4;

export interface FixOptions {
  onNote?: (note: string) => void;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Asks for shorter translations and adds those that fit to fixes.json. The files of the app are
 * never touched. When the provider fails, what is done so far is kept, and the error comes after.
 */
export async function suggestTranslations(
  folder: string,
  { provider, model, glossary = {}, tone }: FixerConfig,
  { onNote = () => undefined, onProgress = () => undefined }: FixOptions = {},
): Promise<Fixes> {
  const checked = await CheckedRun.open(folder, onNote);
  const jobs = await jobsOf(checked, { glossary, tone }, onNote);
  const asked = provider === 'claude' ? await claude(model!) : provider;
  const done = new Map<Job, TranslationFix>();
  const waiting = [...jobs];
  let count = 0;
  const work = async () => {
    for (let job = waiting.shift(); job; job = waiting.shift()) {
      try {
        done.set(job, await shorten(job, asked, checked));
      } catch (error) {
        if (!(error instanceof NoAnswer)) {
          // The others stop as well: the key, the network or the service is the problem.
          waiting.length = 0;
          throw error;
        }
        onNote(`Nothing for ${job.language} ${job.key}: ${error.message}`);
      }
      onProgress(++count, jobs.length);
    }
  };
  const results = await Promise.allSettled(Array.from({ length: PARALLEL }, work));
  const { css } = await readFixes(folder);
  const fixes: Fixes = {
    schemaVersion: SCHEMA_VERSION,
    css,
    provider: { name: asked.name, ...(asked.model !== undefined && { model: asked.model }) },
    translations: jobs.flatMap((job) => done.get(job) ?? []),
  };
  await write(folder, fixes);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
  return fixes;
}

/** Exactly what the first round of questions would send. */
export async function questionsFor(
  folder: string,
  { glossary = {}, tone }: FixerConfig,
  onNote: (note: string) => void = () => undefined,
): Promise<ShortenTask[]> {
  const jobs = await jobsOf(await CheckedRun.open(folder), { glossary, tone }, onNote);
  return jobs.map(({ task }) => task);
}
