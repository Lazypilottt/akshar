import { SEVERITIES, type FailureClass, type Severity } from '@akshar/capture/kinds';
import type {
  Change,
  CodeFinding,
  Comparison,
  CssFix,
  Finding,
  Findings,
  Fixes,
  Rect,
  Run,
  Screen,
  Size,
  TranslationFix,
} from '@akshar/capture/schema';

export type {
  Change,
  CodeFinding,
  CssFix,
  Finding,
  Fixes,
  Rect,
  Run,
  Screen,
  Size,
  TranslationFix,
};
export type Occurrence = Finding['occurrences'][number];

/** Everything the viewer knows after loading, before it opens a single screen. */
export interface Report {
  run: Omit<Run, 'screens'>;
  screens: Screen[];
  screen: Map<string, Screen>;
  findings: Finding[];
  /** Findings of the source code that no screen shows. */
  inCode: CodeFinding[];
  /** What would fix the findings, by the id of the finding. */
  css: Map<string, CssFix>;
  shorter: Map<string, TranslationFix>;
  /** Who suggested the shorter translations. */
  provider: string | undefined;
  /** What changed since an earlier run, when "akshar compare" was used. */
  comparison:
    { changes: Change[]; since: string | undefined; before: Report | undefined } | undefined;
}

/** A comparison as it is stored, and the earlier run. */
export interface Compared {
  comparison: Comparison;
  before?: { run: Run; findings: SomeFindings };
}

/** Reports of older versions have no findings from the source code. */
type SomeFindings = Omit<Findings, 'inCode'> & Partial<Pick<Findings, 'inCode'>>;

export function createReport(
  { screens, ...run }: Run,
  { findings, inCode = [] }: SomeFindings,
  fixes?: Fixes,
  compared?: Compared,
): Report {
  const screen = new Map(screens.map((item) => [item.id, item]));
  const { css = [], translations = [], provider } = fixes ?? {};
  return {
    ...{ run, screens, screen, findings, inCode },
    css: new Map(css.map((fix) => [fix.finding, fix])),
    shorter: new Map(translations.flatMap((fix) => fix.findings.map((id) => [id, fix]))),
    provider: provider && [provider.name, provider.model].filter(Boolean).join(', '),
    comparison: compared && {
      changes: compared.comparison.changes,
      since: compared.comparison.before?.startedAt,
      before: compared.before && createReport(compared.before.run, compared.before.findings),
    },
  };
}

/** The findings of a report and those that only the earlier run had, to filter them together. */
export function withEarlier(report: Report): Report {
  const before = report.comparison?.before;
  if (!before) return report;
  const now = new Set([...report.findings, ...report.inCode].map(({ id }) => id));
  const only = <T extends { id: string }>(findings: T[]) =>
    findings.filter(({ id }) => !now.has(id));
  return {
    ...report,
    screen: new Map([...before.screen, ...report.screen]),
    findings: [...report.findings, ...only(before.findings)],
    inCode: [...report.inCode, ...only(before.inCode)],
  };
}

/** What the reader wants to see. An empty list means "all". */
export interface Filters {
  severity: Severity[];
  kind: FailureClass[];
  language: string[];
  route: string[];
  viewport: string[];
  engine: string[];
  fonts: string[];
  text: string;
}
export type ListFilter = Exclude<keyof Filters, 'text'>;

const has = <T>(wanted: readonly T[], value: T) => wanted.length === 0 || wanted.includes(value);

const matchesScreen = (filters: Filters, screen: Screen) =>
  has(filters.viewport, screen.viewport) &&
  has(filters.engine, screen.engine as string) &&
  has(filters.fonts, screen.fonts);

const includes = (text: string | undefined, part: string) =>
  text !== undefined && text.toLocaleLowerCase().includes(part);

/** The findings that match, each with only the places that match. Worst first, as in the file. */
export function filterFindings(report: Report, filters: Filters): Finding[] {
  const part = filters.text.trim().toLocaleLowerCase();
  const rank = (severity: Severity) => SEVERITIES.indexOf(severity);
  const found: Finding[] = [];
  for (const finding of report.findings) {
    if (!has(filters.kind, finding.class)) continue;
    if (!has(filters.language, finding.language) || !has(filters.route, finding.route)) continue;
    const occurrences = finding.occurrences.filter((item) =>
      matchesScreen(filters, report.screen.get(item.screen)!),
    );
    const worst = occurrences[0];
    if (!worst || !has(filters.severity, worst.severity)) continue;
    const { text, sourceText, key, selector, title } = finding;
    if (part && ![text, sourceText, key, selector, title].some((item) => includes(item, part)))
      continue;
    const { severity, message } = worst;
    found.push(
      occurrences.length === finding.occurrences.length
        ? finding
        : { ...finding, occurrences, severity, message },
    );
  }
  return found.sort((a, b) => rank(a.severity) - rank(b.severity));
}

/** The findings of the source code that match. A screen or a browser has none of them. */
export function filterInCode(report: Report, filters: Filters): CodeFinding[] {
  const { route, viewport, engine, fonts } = filters;
  if ([route, viewport, engine, fonts].some((wanted) => wanted.length > 0)) return [];
  const part = filters.text.trim().toLocaleLowerCase();
  return report.inCode.filter(
    ({ class: kind, severity, language, text, key, title, code }) =>
      has(filters.kind, kind) &&
      has(filters.severity, severity) &&
      (language === undefined || has(filters.language, language)) &&
      (!part || [text, key, title, code.file].some((item) => includes(item, part))),
  );
}

export type Counts = Record<Severity, number>;
export const countSeverities = (findings: readonly { severity: Severity }[]): Counts => {
  const counts: Counts = { critical: 0, serious: 0, minor: 0 };
  for (const { severity } of findings) counts[severity]++;
  return counts;
};

/** One screen in one language on the wall. */
export interface Cell {
  route: string;
  language: string;
  /** The picture to show. Missing when this combination was never captured. */
  screen: Screen | undefined;
  findings: Finding[];
  severity: Severity | undefined;
  /** False when filters are active and this cell has nothing for them. */
  matches: boolean;
}

export interface WallRow {
  route: Run['routes'][number];
  cells: Cell[];
  counts: Counts;
}

export const cellKey = (route: string, language: string) => `${route}/${language}`;

/** Rows of screens and columns of languages. The source language stands first, to compare with. */
export function buildWall(
  report: Report,
  filters: Filters,
  findings: readonly Finding[],
  { worstFirst, withText }: { worstFirst: boolean; withText?: ReadonlySet<string> | undefined },
): { languages: string[]; rows: WallRow[] } {
  const { run } = report;
  const languages = [
    run.sourceLanguage,
    ...run.languages.filter((language) => has(filters.language, language)),
  ];
  const pictures = new Map<string, Screen>();
  for (const screen of report.screens) {
    const name = cellKey(screen.route, screen.language);
    if (!pictures.has(name) && matchesScreen(filters, screen)) pictures.set(name, screen);
  }
  const forFindings = filters.severity.length > 0 || filters.kind.length > 0;
  const searching = forFindings || withText !== undefined;
  const byCell = Map.groupBy(findings, ({ route, language }) => cellKey(route, language));
  const rows = run.routes
    .filter((route) => has(filters.route, route.id))
    .map((route): WallRow => {
      const cells = languages.map((language): Cell => {
        const here = byCell.get(cellKey(route.id, language)) ?? [];
        const screen = pictures.get(cellKey(route.id, language));
        return {
          ...{ route: route.id, language, screen, findings: here },
          severity: here[0]?.severity,
          matches:
            here.length > 0 ||
            !searching ||
            // The kind and the severity ask for findings, a text for any place that shows it.
            (!forFindings && withText?.has(cellKey(route.id, language)) === true),
        };
      });
      return { route, cells, counts: countSeverities(cells.flatMap((cell) => cell.findings)) };
    })
    .filter((row) => row.cells.some((cell) => cell.matches));
  if (worstFirst) {
    rows.sort((a, b) => {
      const difference = SEVERITIES.map((name) => b.counts[name] - a.counts[name]);
      return difference.find((value) => value !== 0) ?? 0;
    });
  }
  return { languages, rows };
}

/** The variants of one screen and language: viewport, engine and fonts. */
export const variantsOf = (report: Report, route: string, language: string) =>
  report.screens.filter((item) => item.route === route && item.language === language);

export const variantName = ({ viewport, engine, fonts }: Screen) =>
  [viewport, engine, fonts].join('--');

/** The same screen, language, size and fonts in every browser of the run. */
export const inEveryBrowser = (report: Report, { route, language, viewport, fonts }: Screen) =>
  variantsOf(report, route, language).filter(
    (item) => item.viewport === viewport && item.fonts === fonts,
  );

/** The browsers that show a finding, when only some of the given screens have it. */
export function onlyIn(finding: Finding, screens: readonly Screen[]): string[] | undefined {
  const captured = screens.filter((screen) => screen.status === 'ok');
  const having = captured.filter((screen) =>
    finding.occurrences.some((place) => place.screen === screen.id),
  );
  if (having.length === 0 || having.length === captured.length) return undefined;
  return having.map((screen) => screen.engine);
}
