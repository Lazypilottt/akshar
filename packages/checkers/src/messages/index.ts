import type { Message } from '@akshar/capture/schema';
import { en, type FindingCatalog, type FindingText, type MessageId, type ReasonId } from './en';

export { en, type FindingCatalog, type FindingText, type MessageId, type ReasonId };

/** Shortens a long text between two words, so that no syllable is cut. */
export function shorten(text: string, limit = 60): string {
  if (text.length <= limit) return text;
  const space = text.lastIndexOf(' ', limit);
  const end = space > 0 ? space : text.indexOf(' ');
  return end > 0 ? `${text.slice(0, end)} …` : text;
}

/** Keeps Urdu that starts with a number from changing the order of the sentence around it. */
const isolate = (text: string) => (/\p{Script=Arabic}/u.test(text) ? `\u2068${text}\u2069` : text);

/** A catalogue in another language, and how to mark what comes from the app and not from Akshar. */
export interface Rendering {
  catalog?: FindingCatalog;
  locale?: string;
  quote?: (text: string, param: string) => string;
}

/** Fills values into a sentence of the catalogue. */
function filler(
  params: Message['params'],
  { catalog = en, locale = 'en', quote = (text) => text }: Rendering,
) {
  const number = new Intl.NumberFormat(locale);
  const named: Record<string, Record<string, string>> = {
    role: catalog.roles,
    edge: catalog.edges,
    language: catalog.languages,
    only: catalog.languages,
    script: catalog.scripts,
    foundScript: catalog.scripts,
  };
  const { beforeNoun = (word) => word } = catalog;
  const value = (name: string) => {
    const param = params[name];
    if (param === undefined) return undefined;
    if (typeof param === 'number') return number.format(param);
    const short = name === 'text' || name === 'hidden' ? shorten(param) : param;
    const word = named[name]?.[param];
    if (word === undefined) return quote(isolate(short), name);
    return name === 'role' || name === 'edge' ? word : beforeNoun(word);
  };
  return (template: string) =>
    template
      .replace(/\[([^\]]*)\]/g, (_, part: string) =>
        [...part.matchAll(/\{(\w+)\}/g)].every(([, name]) => params[name!] !== undefined)
          ? part
          : '',
      )
      // A number and its unit stay on one line.
      .replace(/\{(\w+)\}( px\b)?/g, (_, name: string, unit = '') => {
        return (value(name) ?? '') + (unit && '\u00a0px');
      });
}

/** Fills in a message of a finding in the language of the catalogue. */
export function renderMessage({ id, params }: Message, rendering: Rendering = {}): FindingText {
  const text = (rendering.catalog ?? en).findings[id as MessageId];
  if (!text) throw new Error(`There is no message "${id}".`);
  const fill = filler(params, rendering);
  return { title: fill(text.title), cause: fill(text.cause), fix: fill(text.fix) };
}

/** Says why a suggested rule for the style sheet helps. */
export function renderReason({ id, params }: Message, rendering: Rendering = {}): string {
  const text = (rendering.catalog ?? en).css[id as ReasonId];
  if (!text) throw new Error(`There is no reason "${id}".`);
  return filler(params, rendering)(text);
}
