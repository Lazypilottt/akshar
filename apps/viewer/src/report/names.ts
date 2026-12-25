import { getLanguage } from '@akshar/script/languages';
import type { MessageKey, Translate } from '../i18n';
import type { ListFilter, Report, Run, Screen } from './model';

/** Names of languages, screens and variants, in the language of the viewer. */
export const languageName = (t: Translate, code: string): string =>
  (t.findings.languages as Record<string, string>)[code] ?? code;

export const nativeName = (code: string): string =>
  code === 'en' ? 'English' : (getLanguage(code)?.nativeName ?? code);

export const routeName = (run: Pick<Run, 'routes'>, id: string): string =>
  run.routes.find((route) => route.id === id)?.name ?? id;

/** English dates have the day before the month, as in India. */
const datesOf = ({ locale }: Translate) => (locale === 'en' ? 'en-GB' : `${locale}-IN`);
/** 24 December 2026 at 14:30, in the time zone of the reader. */
export const dateOf = (t: Translate, time: string) =>
  new Intl.DateTimeFormat(datesOf(t), {
    dateStyle: 'long',
    timeStyle: 'short',
    hourCycle: 'h23',
  }).format(new Date(time));
/** A day without a time, which is the same in every time zone. */
export const dayOf = (t: Translate, day: string) =>
  new Intl.DateTimeFormat(datesOf(t), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(day));
/** One, two and three */
export const listOf = ({ locale }: Translate, parts: string[]) =>
  new Intl.ListFormat(locale).format(parts);

const ENGINES: Record<string, string> = {
  chromium: 'Chromium',
  firefox: 'Firefox',
  webkit: 'WebKit',
};
export const engineName = (name: string) => ENGINES[name] ?? name;
/** Chromium and Firefox */
export const engineNames = (t: Translate, names: string[]) => listOf(t, names.map(engineName));

const FONTS: Record<string, MessageKey> = {
  noto: 'fonts.noto',
  contrast: 'fonts.contrast',
  'low-end-android': 'fonts.low-end-android',
  system: 'fonts.system',
};
export const fontsName = (t: Translate, name: string) => (FONTS[name] ? t(FONTS[name]) : name);

export function viewportName(run: Pick<Run, 'viewports'>, name: string): string {
  const viewport = run.viewports.find((item) => item.name === name);
  return viewport ? `${viewport.width}\u00a0×\u00a0${viewport.height}` : name;
}

/** The size of a variant, and its fonts when they are not the usual ones. */
export function sizeLabel(t: Translate, { run }: Report, screen: Screen): string {
  const parts = [viewportName(run, screen.viewport)];
  if (run.fontProfiles.length > 1 && screen.fonts !== run.fontProfiles[0]) {
    parts.push(fontsName(t, screen.fonts));
  }
  return parts.join(', ');
}

/** Only what tells the variants of this run apart. */
export function variantLabel(t: Translate, report: Report, screen: Screen): string {
  const size = sizeLabel(t, report, screen);
  return report.run.engines.length > 1 ? `${size}, ${engineName(screen.engine)}` : size;
}

/** The name of one value of a filter. */
export function filterValueName(t: Translate, run: Report['run'], name: ListFilter, value: string) {
  switch (name) {
    case 'severity':
    case 'kind':
      return t(`${name}.${value}` as MessageKey);
    case 'language':
      return languageName(t, value);
    case 'route':
      return routeName(run, value);
    case 'viewport':
      return viewportName(run, value);
    case 'engine':
      return engineName(value);
    case 'fonts':
      return fontsName(t, value);
  }
}
