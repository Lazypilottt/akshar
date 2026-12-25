import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';

/** How messages are written: placeholders, and forms for one and many. */
export type Library = 'icu' | 'i18next' | 'vue-i18n';

/** The library that the nearest package.json names, from any of the folders on up. */
export async function findLibrary(folders: string[], messages: Iterable<string>): Promise<Library> {
  for (const folder of folders) {
    const found = await libraryNear(folder);
    if (found) return found;
  }
  let library: Library = 'icu';
  for (const message of messages) {
    // {n, plural, one {{n} day}} also has two brackets in a row.
    if (/\{\s*\w+\s*,\s*(?:plural|select)\s*,/.test(message)) return 'icu';
    if (/\{\{\s*[\w.]+\s*\}\}/.test(message)) library = 'i18next';
  }
  return library;
}

async function libraryNear(folder: string): Promise<Library | undefined> {
  for (let at = folder; ; at = dirname(at)) {
    const text = await readFile(join(at, 'package.json'), 'utf8').catch(() => '{}');
    const { dependencies, devDependencies } = JSON.parse(text) as Record<string, object>;
    const names = Object.keys({ ...dependencies, ...devDependencies });
    const has = (pattern: RegExp) => names.some((name) => pattern.test(name));
    if (has(/^(react-intl|next-intl|i18next-icu|@formatjs\/|intl-messageformat$)/)) return 'icu';
    if (has(/^(vue-i18n|@nuxtjs\/i18n)$/)) return 'vue-i18n';
    if (has(/i18next/)) return 'i18next';
    if (at === dirname(at)) return undefined;
  }
}

/** The place of one value in a message, with the text around it. */
export interface Slot {
  name: string;
  before: string;
  after: string;
  /** What the message says there, for example {count} or {{count}}. */
  source: string;
}

export interface Shape {
  /** The values that a message shows as they are. */
  slots: Slot[];
  /** Whether it has other words for one than for many. */
  hasPlural: boolean;
}

const withoutTags = (text: string) => text.replace(/<[^>]*>/g, '');

/** Reads the placeholders of a message. A message that cannot be read has none. */
export function shapeOf(message: string, library: Library): Shape {
  if (library === 'icu') return icuShape(message);
  const pattern =
    library === 'i18next' ? /\{\{-?\s*([\w.]+)\s*(?:,[^}]*)?\}\}/g : /\{\s*([a-z_][\w.]*)\s*\}/gi;
  const slots = [...message.matchAll(pattern)].map(({ index, 0: source, 1: name }) => ({
    name: name!,
    before: withoutTags(message.slice(0, index)),
    after: withoutTags(message.slice(index + source.length)),
    source,
  }));
  // html10n writes {[ plural(count) one: …, other: … ]}
  const hasPlural =
    (library === 'vue-i18n' && message.includes(' | ')) || /\{\[\s*plural\(/.test(message);
  return { slots, hasPlural };
}

function icuShape(message: string): Shape {
  let elements: MessageFormatElement[];
  try {
    elements = parse(message, { ignoreTag: true, captureLocation: true });
  } catch {
    return { slots: [], hasPlural: false };
  }
  const slots: Slot[] = [];
  let hasPlural = false;
  const textOf = (list: MessageFormatElement[]) =>
    withoutTags(list.map((item) => (item.type === TYPE.literal ? item.value : '')).join(''));
  const walk = (list: MessageFormatElement[], inPlural: boolean) => {
    for (const [index, item] of list.entries()) {
      if (item.type === TYPE.plural || item.type === TYPE.select) {
        const isPlural = item.type === TYPE.plural;
        hasPlural ||= isPlural;
        for (const option of Object.values(item.options)) walk(option.value, inPlural || isPlural);
      } else if (!inPlural && (item.type === TYPE.argument || item.type === TYPE.number)) {
        const { start, end } = item.location!;
        slots.push({
          name: item.value,
          before: textOf(list.slice(0, index)),
          after: textOf(list.slice(index + 1)),
          source: message.slice(start.offset, end.offset),
        });
      }
    }
  };
  walk(elements, false);
  return { slots, hasPlural };
}

/** A placeholder as the library writes it. */
export const placeholder = (name: string, library: Library) =>
  library === 'i18next' ? `{{${name}}}` : `{${name}}`;

/** A message with a form for one and one for many, as the library writes it. */
export function pluralMessage(
  library: Library,
  count: string,
  parts: { before: string; one: string; other: string; after: string },
  /** The name in the translation file, for libraries that store each form on its own. */
  key = 'key',
): string {
  const { before, one, other, after } = parts;
  if (library === 'icu') {
    return `${before}{${count}, plural, one {# ${one}} other {# ${other}}}${after}`;
  }
  const number = placeholder(count, library);
  const [single, many] = [one, other].map((words) => `${before}${number} ${words}${after}`);
  return library === 'vue-i18n'
    ? `${single} | ${many}`
    : `${key}_one: “${single}”, ${key}_other: “${many}”`;
}
