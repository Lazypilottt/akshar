import type { Message } from '@akshar/capture/schema';
import { en, type FindingCatalog, type FindingText, type MessageId } from './en';

export { en, type FindingCatalog, type FindingText, type MessageId };

/** Shortens a long text between two words, so that no syllable is cut. */
export function shorten(text: string, limit = 60): string {
  if (text.length <= limit) return text;
  const space = text.lastIndexOf(' ', limit);
  const end = space > 0 ? space : text.indexOf(' ');
  return end > 0 ? `${text.slice(0, end)} …` : text;
}

/** Keeps Urdu that starts with a number from changing the order of the sentence around it. */
const isolate = (text: string) => (/\p{Script=Arabic}/u.test(text) ? `\u2068${text}\u2069` : text);

/** Fills in a message of a finding in the language of the catalogue. */
export function renderMessage(
  { id, params }: Message,
  catalog: FindingCatalog = en,
  locale = 'en',
): FindingText {
  const number = new Intl.NumberFormat(locale);
  const named: Record<string, Record<string, string>> = {
    role: catalog.roles,
    edge: catalog.edges,
    language: catalog.languages,
    script: catalog.scripts,
    foundScript: catalog.scripts,
  };
  const value = (name: string) => {
    const param = params[name];
    if (param === undefined) return undefined;
    if (typeof param === 'number') return number.format(param);
    const short = name === 'text' || name === 'hidden' ? shorten(param) : param;
    return named[name]?.[param] ?? isolate(short);
  };
  const fill = (template: string) =>
    template
      .replace(/\[([^\]]*)\]/g, (_, part: string) =>
        [...part.matchAll(/\{(\w+)\}/g)].every(([, name]) => params[name!] !== undefined)
          ? part
          : '',
      )
      .replace(/\{(\w+)\}/g, (_, name: string) => value(name) ?? '');
  const text = catalog.findings[id as MessageId];
  if (!text) throw new Error(`There is no message "${id}".`);
  return { title: fill(text.title), cause: fill(text.cause), fix: fill(text.fix) };
}
