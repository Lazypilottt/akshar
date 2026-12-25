import type { CodeFinding, Finding, Findings, Run, Screen } from '@akshar/capture/schema';
import { createReport } from '../src/report/model';

const SIZE = { small: { width: 360, height: 800 }, large: { width: 1280, height: 800 } };

export const screen = (
  route: string,
  language: string,
  viewport: 'small' | 'large' = 'small',
): Screen => ({
  id: `${route}--${language}--${viewport}--chromium--noto`,
  ...{ route, language, viewport, engine: 'chromium', fonts: 'noto' },
  url: `http://localhost/${route}`,
  status: 'ok',
  texts: 1,
  ...SIZE[viewport],
});

/** A finding on the given screens, all with the same severity unless told otherwise. */
export function finding(
  id: string,
  on: { screen: Screen; severity?: Finding['severity'] }[],
  more: Partial<Finding> = {},
): Finding {
  const message: Finding['message'] = { id: 'untranslated.same', params: {} };
  const occurrences = on.map(({ screen, severity = 'serious' }) => ({
    ...{ screen: screen.id, severity, message, text: 0 },
    area: { x: 0, y: 0, width: 10, height: 10 },
  }));
  return {
    id,
    class: 'untranslated',
    severity: occurrences[0]!.severity,
    route: on[0]!.screen.route,
    language: on[0]!.screen.language,
    selector: `main > .${id}`,
    text: id,
    ...{ title: id, cause: '', fix: '' },
    message,
    occurrences,
    ...more,
  };
}

export function report(
  findings: Finding[],
  change: Partial<Run> = {},
  inCode: Partial<CodeFinding>[] = [],
) {
  const routes = ['home', 'cart'].map((id) => ({ id, path: `/${id}`, name: id }));
  const languages = ['hi', 'ta'];
  const run = {
    schemaVersion: '1.0',
    name: 'Shop',
    sourceLanguage: 'en',
    languages,
    routes,
    viewports: [
      { name: 'small', ...SIZE.small },
      { name: 'large', ...SIZE.large },
    ],
    engines: [{ name: 'chromium', version: '1' }],
    fontProfiles: ['noto'],
    screens: routes.flatMap(({ id }) =>
      ['en', ...languages].flatMap((code) => [screen(id, code), screen(id, code, 'large')]),
    ),
    ...change,
  } as unknown as Run;
  return createReport(run, { schemaVersion: '1.0', findings, inCode } as unknown as Findings);
}
