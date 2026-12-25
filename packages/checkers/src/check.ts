import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readCapture, readRun, readRunMessages } from '@akshar/capture';
import {
  FAILURE_CLASSES,
  SCHEMA_VERSION,
  SEVERITIES,
  type Capture,
  type CapturedText,
  type Code,
  type CodeFinding,
  type CodeProblem,
  type FailureClass,
  type Finding,
  type Findings,
  type Run,
  type Screen,
} from '@akshar/capture/schema';
import { getLanguage } from 'akshar-script';
import { clipping } from './clipping';
import { codeFile } from './code';
import { CodeOnScreen, concatenated } from './concatenated';
import { format } from './format';
import { renderMessage } from './messages';
import { missingGlyphs } from './missing-glyphs';
import { lengthRisk } from './length-risk';
import { Microscope } from './microscope';
import { overflow } from './overflow';
import { pairTexts } from './pair';
import { shaping } from './shaping';
import { brokenSyllable, cutSyllable } from './syllable';
import { untranslated } from './untranslated';
import { FontShelf, type Typeset } from './typeset';
import type { Checker, Problem } from './types';
import { Wording } from './wording';

const CHECKERS = {
  overflow,
  clipping,
  shaping,
  'missing-glyphs': missingGlyphs,
  'cut-syllable': cutSyllable,
  'broken-syllable': brokenSyllable,
  untranslated,
  format,
  concatenated,
} satisfies Partial<Record<FailureClass, Checker>>;
/** Stress text shows mistakes in CSS and fonts. What it says means nothing. */
const STRESS_CHECKERS = {
  clipping,
  shaping,
  'missing-glyphs': missingGlyphs,
  'broken-syllable': brokenSyllable,
  'length-risk': lengthRisk,
} satisfies Partial<Record<FailureClass, Checker>>;
const checkersFor = (mode: Run['mode']): Partial<Record<FailureClass, Checker>> =>
  mode === 'pseudo' ? STRESS_CHECKERS : CHECKERS;
/** The kinds of bugs that Akshar looks for so far. */
export const checkedIn = (mode: Run['mode']) => Object.keys(checkersFor(mode)) as FailureClass[];

/** Mistakes in the words themselves. Who quotes somebody else's words with them made no mistake. */
const isInTheWords = ({ message: { id } }: Problem) =>
  /^(untranslated|format)\.|^shaping\.(loose-mark|vowel|letter-forms)$|-syllable\.code$/.test(id);

export function checkScreen(
  run: Pick<Run, 'viewports' | 'allowWords' | 'mode'>,
  screen: Screen,
  capture: Capture,
  source: Capture | undefined,
  fonts: FontShelf,
  wording: Wording = new Wording(),
  code?: CodeOnScreen,
): Problem[] {
  const language = getLanguage(screen.language);
  if (!language) return [];
  const pair = pairTexts(source);
  const laidOut = new Map<CapturedText, Typeset>();
  const typeset = (text: CapturedText) => {
    const known = laidOut.get(text) ?? fonts.typeset(text, capture, screen);
    laidOut.set(text, known);
    return known;
  };
  const input = {
    screen,
    viewport: run.viewports.find((viewport) => viewport.name === screen.viewport)!,
    language,
    capture,
    sourceOf: (text: CapturedText) => pair(text, capture),
    allowWords: run.allowWords,
    typeset,
    wording,
    code,
  };
  const problems = Object.values(checkersFor(run.mode))
    .flatMap((check) => check(input))
    .filter((problem) => !(problem.text.asIs && isInTheWords(problem)));
  if (run.mode === 'translations') return problems;
  // Nobody can read stress text, so the findings quote the text that it replaced.
  for (const { text, message } of problems) {
    const english = input.sourceOf(text)?.text;
    if (english !== undefined && 'text' in message.params) message.params['text'] = english;
  }
  return problems;
}

/** Made from what survives cosmetic changes, never from positions on the screen. */
export function fingerprint(problem: Problem, screen: Screen): string {
  const { key, selector } = problem.text;
  const place = problem.place ?? (key ? `key ${key}` : selector);
  const parts = [screen.route, place, screen.language, problem.class];
  return createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 12);
}

const rank = (severity: Finding['severity']) => SEVERITIES.indexOf(severity);

/** Joins the problems of all screens: one finding per place, language and kind of bug. */
export function group(
  run: Pick<Run, 'routes' | 'languages' | 'screens'>,
  found: { screen: Screen; problem: Problem; source: CapturedText | undefined }[],
): Finding[] {
  const findings = new Map<string, Finding>();
  for (const { screen, problem, source } of found) {
    const { text, severity, area, message } = problem;
    const id = fingerprint(problem, screen);
    const occurrence = { screen: screen.id, text: text.index, area, severity, message };
    const known = findings.get(id);
    if (known) {
      known.occurrences.push(occurrence);
      continue;
    }
    findings.set(id, {
      id,
      class: problem.class,
      severity,
      route: screen.route,
      language: screen.language,
      selector: text.selector,
      ...(text.key !== undefined && { key: text.key }),
      text: text.text,
      ...(source && { sourceText: source.text }),
      ...(problem.code && { code: problem.code }),
      message,
      title: '',
      cause: '',
      fix: '',
      occurrences: [occurrence],
    });
  }
  const order = {
    route: new Map(run.routes.map((route, index) => [route.id, index])),
    language: new Map(run.languages.map((code, index) => [code, index])),
    screen: new Map(run.screens.map((screen, index) => [screen.id, index])),
  };
  for (const finding of findings.values()) {
    finding.occurrences.sort(
      (a, b) =>
        rank(a.severity) - rank(b.severity) ||
        order.screen.get(a.screen)! - order.screen.get(b.screen)! ||
        a.text - b.text,
    );
    // The advice has to help at every size of the window, so the place that needs most decides.
    const least = finding.occurrences.map(({ message }) => Number(message.params['minimum'] ?? 0));
    const minimum = Math.max(...least);
    for (const place of finding.occurrences) {
      if (!('minimum' in place.message.params)) continue;
      place.message = { ...place.message, params: { ...place.message.params, minimum } };
    }
    const worst = finding.occurrences[0]!;
    finding.severity = worst.severity;
    finding.message = worst.message;
    Object.assign(finding, renderMessage(worst.message));
  }
  return [...findings.values()].sort(
    (a, b) =>
      rank(a.severity) - rank(b.severity) ||
      order.route.get(a.route)! - order.route.get(b.route)! ||
      order.language.get(a.language)! - order.language.get(b.language)! ||
      FAILURE_CLASSES.indexOf(a.class) - FAILURE_CLASSES.indexOf(b.class) ||
      a.id.localeCompare(b.id),
  );
}

/** The mistakes that are certain, but that no screen of the run shows. */
export function onlyInCode(problems: readonly CodeProblem[]): CodeFinding[] {
  const findings = new Map<string, CodeFinding>();
  for (const { certain, place, language, key, runs, text, severity, message } of problems) {
    if (!certain) continue;
    const keys = runs?.flat().flatMap((part) => part.keys ?? []) ?? [key];
    const id = createHash('sha256')
      .update(['code', place.file, message.id, ...keys, language ?? ''].join('\n'))
      .digest('hex')
      .slice(0, 12);
    const params = { ...message.params, text };
    findings.set(id, {
      ...{ id, class: 'concatenated', severity, text, code: place },
      ...(key !== undefined && { key }),
      ...(language !== undefined && { language }),
      message: { ...message, params },
      ...renderMessage({ ...message, params }),
    });
  }
  return [...findings.values()];
}

/** Checks every screen of a run. Writes findings.json and the shaping folder next to run.json. */
export async function checkRun(folder: string, onNote?: (note: string) => void): Promise<Findings> {
  const run = await readRun(folder);
  const fonts = new FontShelf(folder, run, onNote);
  const captured = run.screens.filter((screen) => screen.status === 'ok');
  const groups = Map.groupBy(captured, ({ route, viewport, engine, fonts }) =>
    [route, viewport, engine, fonts].join('\n'),
  );
  const captures = new Map<string, Capture>();
  const shown = new Map<string, Set<string>>();
  for (const screen of captured) {
    const capture = await readCapture(folder, screen);
    captures.set(screen.id, capture);
    const texts = shown.get(screen.language) ?? new Set();
    shown.set(screen.language, texts);
    for (const { text } of capture.texts) texts.add(text);
  }
  // Runs without the source code have no such file.
  const { problems = [] } = JSON.parse(
    await readFile(codeFile(folder), 'utf8').catch(() => '{}'),
  ) as Partial<Code>;
  const seen = new Set<CodeProblem>();
  const sourceMessages = await readRunMessages(folder, run, run.sourceLanguage);
  const wording = new Map<string, Wording>();
  const code = new Map<string, CodeOnScreen>();
  for (const [language, texts] of shown) {
    const messages = await readRunMessages(folder, run, language);
    wording.set(language, new Wording(messages, texts));
    code.set(language, new CodeOnScreen(problems, messages, sourceMessages, seen));
  }
  const found: Parameters<typeof group>[1] = [];
  for (const screens of groups.values()) {
    const sourceScreen = screens.find((screen) => screen.language === run.sourceLanguage);
    const source = sourceScreen && captures.get(sourceScreen.id);
    const pair = pairTexts(source);
    for (const screen of screens) {
      if (screen === sourceScreen) continue;
      const capture = captures.get(screen.id)!;
      await fonts.prepare(capture);
      const known = [wording.get(screen.language), code.get(screen.language)] as const;
      for (const problem of checkScreen(run, screen, capture, source, fonts, ...known)) {
        found.push({ screen, problem, source: pair(problem.text, capture) });
      }
    }
  }
  const findings: Findings = {
    schemaVersion: SCHEMA_VERSION,
    findings: group(run, found),
    inCode: onlyInCode(problems.filter((problem) => !seen.has(problem))),
  };
  await writeFile(join(folder, 'findings.json'), `${JSON.stringify(findings, null, 1)}\n`);

  const microscopes = new Map<string, Microscope>();
  const screens = new Map(run.screens.map((screen) => [screen.id, screen]));
  for (const finding of findings.findings) {
    const worst = finding.occurrences[0]!;
    const capture = captures.get(worst.screen)!;
    const microscope = microscopes.get(finding.language) ?? new Microscope(finding.language);
    microscopes.set(finding.language, microscope);
    const text = capture.texts[worst.text]!;
    microscope.add(finding, fonts.typeset(text, capture, screens.get(worst.screen)!));
  }
  await rm(join(folder, 'shaping'), { recursive: true, force: true });
  await mkdir(join(folder, 'shaping'));
  for (const [language, microscope] of microscopes) {
    if (microscope.isEmpty) continue;
    await writeFile(join(folder, `shaping/${language}.json`), JSON.stringify(microscope));
  }
  return findings;
}
