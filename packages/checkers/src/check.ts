import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readCapture, readRun } from '@akshar/capture';
import {
  FAILURE_CLASSES,
  SCHEMA_VERSION,
  SEVERITIES,
  type Capture,
  type CapturedText,
  type FailureClass,
  type Finding,
  type Findings,
  type Run,
  type Screen,
} from '@akshar/capture/schema';
import { getLanguage } from '@akshar/script';
import { clipping } from './clipping';
import { format } from './format';
import { renderMessage } from './messages';
import { overflow } from './overflow';
import { untranslated } from './untranslated';
import type { Checker, Problem } from './types';

const CHECKERS = { overflow, clipping, untranslated, format } satisfies Partial<
  Record<FailureClass, Checker>
>;
/** The kinds of bugs that Akshar looks for so far. */
export const CHECKED = Object.keys(CHECKERS) as (keyof typeof CHECKERS)[];

/**
 * Pairs texts of two languages of one screen: by message key where the app marks it, otherwise by
 * the place in the page. Repeated keys, as in lists, are counted.
 */
export function pairTexts(source: Capture | undefined) {
  if (!source) return () => undefined;
  const number = (texts: CapturedText[]) => {
    const counts = new Map<string, number>();
    return texts.map((text) => {
      const name = text.key ?? text.selector;
      const count = counts.get(name) ?? 0;
      counts.set(name, count + 1);
      return `${name} ${count}`;
    });
  };
  const places = new Map(number(source.texts).map((name, index) => [name, source.texts[index]!]));
  const cache = new WeakMap<Capture, string[]>();
  return (text: CapturedText, capture: Capture) => {
    const names = cache.get(capture) ?? number(capture.texts);
    cache.set(capture, names);
    return places.get(names[text.index]!);
  };
}

export function checkScreen(
  run: Pick<Run, 'viewports' | 'allowWords'>,
  screen: Screen,
  capture: Capture,
  source: Capture | undefined,
): Problem[] {
  const language = getLanguage(screen.language);
  if (!language) return [];
  const pair = pairTexts(source);
  const input = {
    screen,
    viewport: run.viewports.find((viewport) => viewport.name === screen.viewport)!,
    language,
    capture,
    sourceOf: (text: CapturedText) => pair(text, capture),
    allowWords: run.allowWords,
  };
  return Object.values(CHECKERS).flatMap((check) => check(input));
}

/** Made from what survives cosmetic changes, never from positions on the screen. */
export function fingerprint(problem: Problem, screen: Screen): string {
  const place = problem.text.key ? `key ${problem.text.key}` : problem.text.selector;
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

/** Checks every screen of a run and writes findings.json next to run.json. */
export async function checkRun(folder: string): Promise<Findings> {
  const run = await readRun(folder);
  const captured = run.screens.filter((screen) => screen.status === 'ok');
  // The same screen in all languages, so that the English capture is read only once.
  const groups = Map.groupBy(captured, ({ route, viewport, engine, fonts }) =>
    [route, viewport, engine, fonts].join('\n'),
  );
  const found: Parameters<typeof group>[1] = [];
  for (const screens of groups.values()) {
    const sourceScreen = screens.find((screen) => screen.language === run.sourceLanguage);
    const source = sourceScreen && (await readCapture(folder, sourceScreen));
    const pair = pairTexts(source);
    for (const screen of screens) {
      if (screen === sourceScreen) continue;
      const capture = await readCapture(folder, screen);
      for (const problem of checkScreen(run, screen, capture, source)) {
        found.push({ screen, problem, source: pair(problem.text, capture) });
      }
    }
  }
  const findings = { schemaVersion: SCHEMA_VERSION, findings: group(run, found) };
  await writeFile(join(folder, 'findings.json'), `${JSON.stringify(findings, null, 1)}\n`);
  return findings;
}
