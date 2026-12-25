import type { CodeProblem } from '@akshar/capture/schema';
import {
  countedNoun,
  isCount,
  isGender,
  lettersIn,
  needsMore,
  singular,
  startsInside,
} from './english';
import type { MessageEntry, MessageFile } from './files';
import { pluralMessage, shapeOf, type Library, type Slot } from './library';

/** The translation files of a run, by language. */
export type Catalogs = Map<string, MessageFile>;

/** i18next stores each form under a key of its own: items_one, items_other. */
const FORM = /^(.+)_(zero|one|two|few|many|other)$/;
const OLD_FORM = /_(?:plural|\d+)$/;

/**
 * Mistakes that the translation files show without the code: a count without a plural rule, a
 * missing plural form, a gender that is put into the text as it is, and pieces of sentences.
 * `used` holds the keys of messages that a problem in the code names already.
 */
export function checkForms(
  catalogs: Catalogs,
  sourceLanguage: string,
  library: Library,
  used: ReadonlySet<string>,
): CodeProblem[] {
  const source = catalogs.get(sourceLanguage);
  if (!source) return [];
  const problems: CodeProblem[] = [];
  const isEnglish = sourceLanguage.split('-')[0] === 'en';
  const isForm = (key: string) =>
    library === 'i18next' &&
    (FORM.test(key) || OLD_FORM.test(key) || source.messages.has(`${key}_other`));

  for (const [key, entry] of source.messages) {
    const add = (
      id: `concatenated.${'plural' | 'gender' | 'fragment' | 'pieces'}`,
      severity: CodeProblem['severity'],
      params: Record<string, string>,
    ) =>
      problems.push({
        place: { file: source.file, line: entry.line },
        ...{ severity, certain: true, key, text: entry.text, language: sourceLanguage },
        message: { id, params: { key, ...params } },
      });
    const { slots, hasPlural } = shapeOf(entry.text, library);
    if (isEnglish && !hasPlural && !isForm(key)) {
      const counted = countIn(entry.text, slots);
      if (counted) {
        const { name, one, other, before, after } = counted;
        const whole = pluralMessage(library, name, { before, one, other, after }, key);
        const params = { count: `{${name}}`, noun: other, whole };
        add('concatenated.plural', 'minor', params);
      }
    }
    const gender = slots.find(({ name }) => isGender(name));
    if (gender) {
      const { name, source: value } = gender;
      const whole = `{${name}, select, male {…} female {…} other {…}}`;
      add('concatenated.gender', 'serious', { value, whole });
    }
    if (used.has(key) || !isEnglish) continue;
    const { text } = entry;
    // Lists and settings that translators keep in a message have several lines.
    if (/\S\s*\n\s*\S/.test(text)) continue;
    const isShort = lettersIn(text) <= 2 || startsInside(text) || needsMore(text);
    if (text.trim() && (/^\s/.test(text) || (/\s$/.test(text) && isShort))) {
      add('concatenated.fragment', 'minor', {});
    }
  }
  if (isEnglish) problems.push(...piecesOf(source, sourceLanguage, used));
  if (library === 'i18next') problems.push(...missingForms(catalogs));
  return problems;
}

/** The first number in a message that is followed by what it counts. */
function countIn(message: string, slots: Slot[]) {
  for (const { name, after, source } of slots) {
    const noun = countedNoun(after);
    if (!noun) continue;
    const last = noun.other.split(' ').at(-1)!.toLowerCase();
    // {days} days
    const isNamedAlike = [last, singular(last)].includes(name.toLowerCase());
    if (!isCount(name) && !isNamedAlike) continue;
    const at = message.indexOf(source);
    const rest = message.slice(at + source.length);
    const end = rest.length - rest.trimStart().length + noun.other.length;
    // Tags between the words would get lost.
    if (rest.slice(0, end).includes('<')) continue;
    const { one, other } = noun;
    const written = /\(e?s\)/.exec(rest.slice(0, end + 4));
    const after2 = rest.slice(written ? written.index + written[0].length : end);
    return { name, one, other, before: message.slice(0, at), after: after2 };
  }
  return undefined;
}

const PIECE =
  /^(.*?)[._-]?(?:(before|prefix|pre|start|begin)|(after|suffix|post|end)|(?:part|piece|fragment|text|line)?[._-]?(\d))$/i;

/** Messages such as terms.part1 and terms.part2 that only make sense one after the other. */
function piecesOf(
  { file, messages }: MessageFile,
  language: string,
  used: ReadonlySet<string>,
): CodeProblem[] {
  const groups = new Map<string, { key: string; order: number; entry: MessageEntry }[]>();
  for (const [key, entry] of messages) {
    const found = PIECE.exec(key);
    if (!found || used.has(key)) continue;
    const [, stem, first, last, number] = found;
    const order = first ? 0 : last ? 100 : Number(number);
    groups.set(stem!, [...(groups.get(stem!) ?? []), { key, order, entry }]);
  }
  return [...groups.values()].flatMap((group): CodeProblem[] => {
    group.sort((a, b) => a.order - b.order);
    const goesOn = group.some(({ entry }, index) => {
      const next = group[index + 1]?.entry.text;
      // Two whole texts in small letters are no sentence, so the first has to be open as well.
      return (
        next !== undefined &&
        startsInside(next) &&
        !/[.!?:]\s*$/.test(entry.text) &&
        !startsInside(entry.text)
      );
    });
    if (!goesOn) return [];
    const [first] = group;
    const pieces = group.map(({ entry }) => `“${entry.text.trim()}”`).join(' + ');
    return [
      {
        place: { file, line: first!.entry.line },
        ...{ severity: 'serious', certain: true, key: first!.key, language },
        text: group.map(({ entry }) => entry.text.trim()).join(' … '),
        message: { id: 'concatenated.pieces', params: { key: first!.key, pieces } },
      },
    ];
  });
}

/** i18next shows the source language when the form for a number is missing. */
function missingForms(catalogs: Catalogs): CodeProblem[] {
  return [...catalogs].flatMap(([language, { file, messages }]) => {
    const needed = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
    const groups = new Map<string, Map<string, MessageEntry>>();
    for (const [key, entry] of messages) {
      const found = FORM.exec(key);
      if (!found || key.includes('_ordinal_')) continue;
      const forms = groups.get(found[1]!) ?? new Map<string, MessageEntry>();
      groups.set(found[1]!, forms.set(found[2]!, entry));
    }
    return [...groups].flatMap(([key, forms]): CodeProblem[] => {
      // Names such as arrow_one and is_one_of look like forms, but show no number.
      const hasNumber = [...forms.values()].some(({ text }) => /\{\{-?\s*count\b/.test(text));
      if (!hasNumber && !(forms.has('other') && forms.size > 1)) return [];
      const missing = needed.filter((form) => !forms.has(form));
      // Without a number the plain key is shown, so it helps here as well.
      if (missing.length === 0 || messages.has(key)) return [];
      const [entry] = forms.values();
      const names = missing.map((form) => `${key}_${form}`).join(', ');
      return [
        {
          place: { file, line: entry!.line },
          ...{ severity: 'serious', certain: true, key, text: entry!.text, language },
          message: { id: 'concatenated.form', params: { key, language, names } },
        },
      ];
    });
  });
}
