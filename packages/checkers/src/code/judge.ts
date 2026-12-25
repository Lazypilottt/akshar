import type { CodePart, CodeProblem } from '@akshar/capture/schema';
import { shorten } from '../messages';
import { endsSentence, isCount, lettersIn, needsMore, singular, startsInside } from './english';
import { placeholder, pluralMessage, type Library } from './library';
import type { Atom, Join, Ref } from './source';

/** What the source language says for a message, and the keys under which its forms are stored. */
export interface Resolved {
  keys: string[];
  text: string | undefined;
}
export type Resolve = (ref: Ref) => Resolved;

type Verdict = Pick<CodeProblem, 'severity' | 'certain'> & {
  id:
    | 'concatenated.open'
    | 'concatenated.continues'
    | 'concatenated.ending'
    | 'concatenated.space'
    | 'concatenated.words'
    | 'concatenated.order'
    | 'concatenated.label';
  piece?: string;
};

type Token =
  | { type: 'message'; text: string | undefined }
  | { type: 'text'; text: string }
  | { type: 'value'; isElement: boolean };
/** Tokens that stand in one sentence, each with whether white space stands before it. */
type Sentence = { token: Token; isApart: boolean }[];

/** What may stand between texts that do not belong to one sentence, such as “Total: 5” or “A, B”. */
const SEPARATOR = /[^\p{L}\p{M}\p{N}\p{Sc}\s.!?…%&'’-]+|\n+|(?<=\s)-(?=\s)|[.!?…]+(?=\s|$)/u;
const UNIT = /^(?:kg|g|mg|km|m|cm|mm|l|ml|[kmgt]b|[kmg]bps|px|x|s|ms|min|h|hr|am|pm|°c)$/i;
const isWord = (text: string) =>
  (text.match(/\p{L}{2,}/gu) ?? []).some((word) => !UNIT.test(word) && !/^\p{Lu}+$/u.test(word));

/** Splits a text at everything that ends a sentence or separates a label from its value. */
function sentencesOf(
  atoms: Atom[],
  resolve: Resolve,
): { sentences: Sentence[]; hasLabel: boolean } {
  const sentences: Sentence[] = [[]];
  let hasLabel = false;
  let isApart = false;
  const add = (token: Token) => {
    sentences.at(-1)!.push({ token, isApart });
    isApart = false;
  };
  const end = () => {
    if (sentences.at(-1)!.length > 0) sentences.push([]);
  };
  for (const atom of atoms) {
    if (atom.type === 'message') {
      const { text } = resolve(atom.refs[0]!);
      add({ type: 'message', text });
      if (text !== undefined && lettersIn(text) > 0 && endsSentence(text)) end();
    } else if (atom.type === 'value') {
      add({ type: 'value', isElement: atom.isElement ?? false });
    } else if (atom.type === 'text') {
      let rest = atom.text;
      while (rest) {
        const found = SEPARATOR.exec(rest);
        const text = rest.slice(0, found?.index);
        if (/^\s/.test(text)) isApart = true;
        // A lone sign or emoji is no part of a sentence.
        if (/[\p{L}\p{N}]/u.test(text)) add({ type: 'text', text: text.trim() });
        if (/\s$/.test(text)) isApart = true;
        if (!found) break;
        if (!/^[.!?…+]/.test(found[0]) && sentences.at(-1)!.length > 0) hasLabel = true;
        end();
        rest = rest.slice(found.index + found[0].length);
      }
    }
  }
  return { sentences: sentences.filter((sentence) => sentence.length > 0), hasLabel };
}

/** Looks for signs that a sentence was taken apart. The clearest sign wins. */
function judgeSentence(
  sentence: Sentence,
  isTemplate: boolean,
  allowWords: ReadonlySet<string>,
): Verdict | undefined {
  if (sentence.length < 2 || !sentence.some(({ token }) => token.type === 'message')) return;
  const found: Verdict[] = [];
  const add = (id: Verdict['id'], piece: string, certain = true) =>
    found.push({ id, piece, severity: 'serious', certain });
  for (const [index, { token, isApart }] of sentence.entries()) {
    const before = sentence[index - 1]?.token;
    const after = sentence[index + 1]?.token;
    if (token.type === 'value') continue;
    const text = token.text;
    if (text === undefined) continue;
    if (token.type === 'text') {
      if (isWord(text) && !allowWords.has(text.toLowerCase())) add('concatenated.words', text);
      continue;
    }
    const letters = lettersIn(text);
    const isSign = letters === 0 && !/[\p{Sc}%]/u.test(text);
    const isEnding =
      letters <= 3 && before?.type === 'message' && !isApart && /^\(?\p{Ll}/u.test(text);
    if (before && (isSign || isEnding)) {
      add('concatenated.ending', text.trim());
    } else if ((before && /^\s+\S/.test(text)) || (after && /\S\s+$/.test(text))) {
      // A quotation mark should not stand alone at the end of a line.
      add('concatenated.space', text.replace(/^\s+|\s+$/g, '\u00a0'));
    } else if (after && needsMore(text)) {
      add('concatenated.open', text.trim());
    } else if (before && startsInside(text) && !UNIT.test(text.trim())) {
      // {icon} {t('save')} looks the same in the code as {count} {t('items')}.
      const isText = sentence
        .slice(0, index)
        .some(({ token: other }) => other.type !== 'value' || !other.isElement);
      add('concatenated.continues', text.trim(), isText);
    }
  }
  const order: Verdict['id'][] = [
    'concatenated.ending',
    'concatenated.open',
    'concatenated.continues',
    'concatenated.space',
    'concatenated.words',
  ];
  // A full stop alone tells less than any word.
  const rank = ({ id, piece }: Verdict) =>
    lettersIn(piece ?? '') === 0 ? order.length : order.indexOf(id);
  found.sort((a, b) => Number(b.certain) - Number(a.certain) || rank(a) - rank(b));
  if (found[0]) return found[0];
  // 5 kg, 10 % and the like are the same in all languages.
  const isValue = ({ token }: Sentence[number]) =>
    token.type !== 'message' || UNIT.test(token.text?.trim() ?? '');
  if (isTemplate || sentence.every(isValue)) return undefined;
  return { id: 'concatenated.order', severity: 'minor', certain: false };
}

/** Says whether a text is put together in a way that other languages cannot follow. */
export function judge(
  join: Join,
  resolve: Resolve,
  library: Library,
  /** Names in small letters that stay the same in all languages. */
  allowWords: ReadonlySet<string> = new Set(),
): CodeProblem[] {
  return splitAt(join.atoms, 'gap').flatMap((atoms): CodeProblem[] => {
    const { sentences, hasLabel } = sentencesOf(atoms, resolve);
    const verdicts = sentences.flatMap(
      (sentence) => judgeSentence(sentence, join.isTemplate, allowWords) ?? [],
    );
    const hasMessage = atoms.some((atom) => atom.type === 'message');
    let verdict = verdicts.find(({ certain }) => certain) ?? verdicts[0];
    if (!verdict && hasLabel && hasMessage && !join.isTemplate) {
      verdict = { id: 'concatenated.label', severity: 'minor', certain: false };
    }
    if (!verdict) return [];
    const isKnown = atoms.every(
      (atom) => atom.type !== 'message' || atom.refs.every((ref) => ref.known),
    );
    const whole = suggest(atoms, resolve, library);
    return [
      {
        place: { file: join.file, line: join.line },
        severity: verdict.severity,
        certain: verdict.certain && isKnown,
        runs: runsOf(atoms, resolve),
        text: tidy(plainText(atoms, resolve)),
        message: {
          id: verdict.id,
          params: {
            pieces: describe(atoms, resolve),
            ...(verdict.piece !== undefined && { piece: verdict.piece }),
            whole,
          },
        },
      },
    ];
  });
}

function splitAt(atoms: Atom[], type: 'gap' | 'edge'): Atom[][] {
  const groups: Atom[][] = [[]];
  for (const atom of atoms) {
    if (atom.type === type) groups.push([]);
    else groups.at(-1)!.push(atom);
  }
  return groups;
}

const isBlank = (part: CodePart) => part.text !== undefined && part.text.trim() === '';

/** The parts as they stand on the screen: every element inside the text is a text of its own. */
function runsOf(atoms: Atom[], resolve: Resolve): CodePart[][] {
  return splitAt(atoms, 'edge')
    .map((run) =>
      run.flatMap((atom): CodePart[] => {
        const optional = 'optional' in atom && atom.optional ? { optional: true as const } : {};
        if (atom.type === 'message') {
          return [{ keys: atom.refs.flatMap((ref) => resolve(ref).keys), ...optional }];
        }
        if (atom.type === 'text') return [{ text: atom.text, ...optional }];
        if (atom.type === 'value') return [{ value: atom.name, ...optional }];
        return [];
      }),
    )
    .filter((run) => !run.every(isBlank));
}

const wordsOf = (ref: Ref, resolve: Resolve) => resolve(ref).text ?? ref.key;

/** “You save” + {amount} + “on this order” */
const describe = (atoms: Atom[], resolve: Resolve) =>
  atoms
    .flatMap((atom) => {
      if (atom.type === 'message') {
        return [`“${shorten(wordsOf(atom.refs[0]!, resolve).trim(), 40)}”`];
      }
      if (atom.type === 'value') return [`{${atom.name}}`];
      return atom.type === 'text' && atom.text.trim() ? [`“${atom.text.trim()}”`] : [];
    })
    .join(' + ');

/** One space between words, and none before the last full stop. */
const tidy = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ (?=[.,!?]$)/, '');

const plainText = (atoms: Atom[], resolve: Resolve) =>
  atoms
    .map((atom) => {
      if (atom.type === 'message') return wordsOf(atom.refs[0]!, resolve);
      if (atom.type === 'value') return `{${atom.name}}`;
      return atom.type === 'text' ? atom.text : '';
    })
    .join('');

/** One message for the whole text, in the source language. */
function suggest(atoms: Atom[], resolve: Resolve, library: Library): string {
  const names = new Map<string, number>();
  const parts = atoms.flatMap((atom): { text: string; count?: string; refs?: Ref[] }[] => {
    if (atom.type === 'message') {
      return [{ text: wordsOf(atom.refs[0]!, resolve), refs: atom.refs }];
    }
    if (atom.type === 'text') return [{ text: atom.text }];
    if (atom.type !== 'value') return [];
    const times = (names.get(atom.name) ?? 0) + 1;
    names.set(atom.name, times);
    const name = times > 1 ? `${atom.name}${times}` : atom.name;
    return [{ text: placeholder(name, library), count: name }];
  });
  const join = (list: typeof parts) => list.map(({ text }) => text).join('');
  // A number, a space and a word: the word has to change with the number.
  for (const [index, { count }] of parts.entries()) {
    const at = parts.findIndex(({ text }, other) => other > index && text.trim() !== '');
    const noun = parts[at];
    if (
      count === undefined ||
      !noun?.refs ||
      !/^\s|\s$/.test(join(parts.slice(index + 1, at)) || noun.text[0]!)
    )
      continue;
    // n > 1 ? t('items') : t('item') names the form for many first.
    const all = noun.refs.map((ref) => wordsOf(ref, resolve).trim());
    const isTurned = all[1] !== undefined && singular(all[0]!) === all[1];
    const [word = '', many] = isTurned ? [all[1], all[0]] : all;
    const next = parts[at + 1];
    const ending = /^\(?(e?s)\)?$/.exec(next?.refs ? next.text : '')?.[1];
    const last = word.split(' ').at(-1)!;
    const single = singular(last);
    const forms = ending
      ? { one: word, other: word + ending }
      : many !== undefined && many !== word
        ? { one: word, other: many }
        : single !== undefined && (isCount(count) || count === 'number')
          ? { one: word.slice(0, -last.length) + single, other: word }
          : undefined;
    if (!forms) continue;
    return pluralMessage(library, count, {
      before: join(parts.slice(0, index)),
      ...forms,
      after: join(parts.slice(at + (ending ? 2 : 1))),
    }).trim();
  }
  return tidy(join(parts));
}
