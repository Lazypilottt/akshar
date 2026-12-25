/** A text or message as its fixed parts. A placeholder stands between two of them. */
type Fixed = string[];

interface Phrase {
  parts: Fixed;
  /** Matches the whole text, with any white space, and with line breaks anywhere. */
  pattern: () => RegExp;
}

/** The end of a text that goes on. */
export const DOTS = /\s*(?:…|\.\.\.)$/;

const LETTER = /\p{L}/gu;
const letters = (text: string) => text.match(LETTER)?.length ?? 0;
/** A shorter match around a placeholder would say little about where a text comes from. */
const ENOUGH_LETTERS = 3;

/**
 * Splits a message at its placeholders: {name}, {{name}}, {count, plural, …}, %s and %(name)s.
 * Tags end a text, because the browser shows what is in them as a text of its own.
 */
export function fixedParts(message: string): Fixed[] {
  const plain = message.replace(/%(?:\d+\$|\(\w+\))?[sd@]/g, '{}').replaceAll('%{', '{');
  return plain.split(/<[^>]*>/).map((piece) => {
    const parts = [''];
    let depth = 0;
    for (const char of piece) {
      if (char === '{' && depth++ === 0) parts.push('');
      else if (char === '}') depth = Math.max(0, depth - 1);
      else if (depth === 0) parts[parts.length - 1] += char;
    }
    return parts;
  });
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** A pattern for a text, with any white space, and with line breaks anywhere. */
export const loosely = (text: string) =>
  Array.from(text.replace(/\s+/g, ' '), (char) =>
    char === ' ' ? '\\s+' : `\\n*${escape(char)}`,
  ).join('');

function phrase(parts: Fixed): Phrase {
  let pattern: RegExp | undefined;
  const build = () => new RegExp(`^${parts.map(loosely).join('[^]+?')}$`, 'u');
  return { parts, pattern: () => (pattern ??= build()) };
}

/** What the texts of a language say in full, from the translation files and from the run itself. */
export class Wording {
  readonly #messages = new Map<string, Phrase[]>();
  readonly #all: Phrase[];
  /** The phrases with enough letters to be recognised. There can be thousands. */
  readonly #telling: Phrase[];

  constructor(messages: Record<string, string> = {}, shown: Iterable<string> = []) {
    for (const [key, message] of Object.entries(messages)) {
      const phrases = fixedParts(message).map(phrase);
      this.#messages.set(
        key,
        phrases.filter(({ parts }) => letters(parts.join('')) > 0),
      );
    }
    this.#telling = Array.from(this.#messages.values())
      .flat()
      .filter(({ parts }) => letters(parts.join('')) >= ENOUGH_LETTERS);
    // Texts on the screen are no proof when they are shortened or wrapped themselves.
    const whole = Array.from(shown).filter((text) => !/(?:…|\.\.\.|\n)/.test(text));
    this.#all = [...Array.from(this.#messages.values()).flat(), ...whole.map((t) => phrase([t]))];
  }

  /**
   * The texts that a shortened one can come from. Each begins with the given start, and ends
   * where the next placeholder stands. The message of the element counts more than all others.
   */
  beginningWith(start: string, key: string | undefined, others: boolean): string[] {
    const complete = (phrases: Phrase[], enough: number) => [
      ...new Set(phrases.flatMap(({ parts }) => completed(start, parts, enough) ?? [])),
    ];
    const own = complete(this.#own(key), 1);
    if (own.length > 0 || !others) return own;
    return complete(this.#all, ENOUGH_LETTERS);
  }

  /** Whether the dots at the end of a text are in its message, as in "Loading…". */
  hasDots(text: string): boolean {
    return this.#all.some(({ parts, pattern }) => DOTS.test(parts.at(-1)!) && pattern().test(text));
  }

  /** Whether a line break stands where the words have none. Undefined when nobody knows. */
  isBreakInWord(before: string, after: string, key: string | undefined): boolean | undefined {
    const own = this.#own(key);
    const answers = (own.length > 0 ? own : this.#all).flatMap(({ pattern }) => {
      const inWord = pattern().test(before + after);
      // A break in the value of a placeholder fits both, and tells nothing.
      return inWord === pattern().test(`${before} ${after}`) ? [] : [inWord];
    });
    return answers.length > 0 ? answers.every(Boolean) : undefined;
  }

  /** Whether one message says the whole text. The message of the element decides, if it has one. */
  isWhole(text: string, key: string | undefined): boolean {
    const own = this.#own(key);
    const phrases = own.length > 0 ? own : this.#telling;
    return phrases.some(({ pattern }) => pattern().test(text));
  }

  #own = (key: string | undefined) => (key === undefined ? [] : (this.#messages.get(key) ?? []));
}

/** Completes the start of a text up to the next placeholder of the phrase. */
function completed(start: string, parts: Fixed, enough: number): string | undefined {
  const [first = '', ...rest] = parts;
  if (first.startsWith(start)) return first;
  for (const [index, part] of rest.entries()) {
    for (let length = Math.min(part.length, start.length); length > 0; length--) {
      const known = part.slice(0, length);
      if (!start.endsWith(known) || letters(known) < enough) continue;
      const head = parts
        .slice(0, index + 1)
        .map(escape)
        .join('[^]+?');
      if (new RegExp(`^${head}[^]+$`).test(start.slice(0, -length)))
        return start + part.slice(length);
    }
  }
  return undefined;
}
