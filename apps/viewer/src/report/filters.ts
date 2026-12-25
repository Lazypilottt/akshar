import { FAILURE_CLASSES, SEVERITIES } from '@akshar/capture/kinds';
import type { Filters, ListFilter } from './model';

/** Everything that can stand after the question mark of an address, always as text. */
export interface Search {
  severity?: string;
  kind?: string;
  language?: string;
  route?: string;
  viewport?: string;
  engine?: string;
  fonts?: string;
  text?: string;
  /** "app" keeps the order of the app; otherwise the worst screens come first. */
  order?: string;
  zoom?: string;
  /** In the inspector: which variant of the screen, and which finding is open. */
  variant?: string;
  finding?: string;
  show?: string;
  /** Opens the Microscope on one syllable of the finding, by its place in the list. */
  syllable?: string;
  /** The step that the Microscope shows, from 1. */
  step?: string;
}

export const LIST_FILTERS: readonly ListFilter[] = [
  'severity',
  'kind',
  'language',
  'route',
  'viewport',
  'engine',
  'fonts',
];
const NAMES = [
  ...LIST_FILTERS,
  'text',
  'order',
  'zoom',
  'variant',
  'finding',
  'show',
  'syllable',
  'step',
] as const;

/** Keeps known names with a value, so that a mistyped address does no harm. */
export function validateSearch(search: Record<string, unknown>): Search {
  const known: Search = {};
  for (const name of NAMES) {
    const value = search[name];
    if (typeof value === 'string' && value !== '') known[name] = value;
  }
  return known;
}

const list = (value: string | undefined) => value?.split(',').filter(Boolean) ?? [];
const only = <T extends string>(values: string[], known: readonly T[]) =>
  values.filter((value): value is T => (known as readonly string[]).includes(value));

export function filtersFrom(search: Search): Filters {
  return {
    severity: only(list(search.severity), SEVERITIES),
    kind: only(list(search.kind), FAILURE_CLASSES),
    language: list(search.language),
    route: list(search.route),
    viewport: list(search.viewport),
    engine: list(search.engine),
    fonts: list(search.fonts),
    text: search.text ?? '',
  };
}

/** Turns one value of a filter on or off. */
export function toggle(search: Search, name: ListFilter, value: string): Search {
  const values = list(search[name]);
  const next = values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
  return withValue(search, name, next.join(','));
}

export function withValue(search: Search, name: keyof Search, value: string): Search {
  const { [name]: _, ...rest } = search;
  return value === '' ? rest : { ...rest, [name]: value };
}

/** The address without the Microscope. */
export const withoutMicroscope = ({ syllable: _, step: __, ...rest }: Search): Search => rest;

export function withoutFilters(search: Search): Search {
  const next = { ...search };
  for (const name of [...LIST_FILTERS, 'text'] as const) delete next[name];
  return next;
}

export const activeFilters = (search: Search) =>
  LIST_FILTERS.flatMap((name) => list(search[name]).map((value) => ({ name, value })));

/** Short addresses that people can read: ?severity=critical,serious&language=ta */
export function stringifySearch(search: Record<string, unknown>): string {
  const parts = Object.entries(search)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '')
    .map(([name, value]) => `${name}=${encodeURIComponent(value).replaceAll('%2C', ',')}`);
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}
export const parseSearch = (text: string): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(text));
