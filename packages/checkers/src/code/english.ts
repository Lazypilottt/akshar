/** The little that Akshar knows about English, to see whether a message is only part of a sentence. */

/** Words that need more words after them. */
const OPEN =
  /(?:^|\s)(?:a|an|the|and|or|by|of|to|from|since|until|for|with|at|than|above|below|between|after|before|within|per|as|into|is|are|was|were|has|have|your|my|our|their|his|her|its|this|that)$/i;
/** These also end complete texts, such as “Sign in” and “Keep me logged in”. */
const OPEN_AFTER_WORDS = /\S+\s+\S+\s+(?:in|on)$/i;
const PHRASE = /\b(?:signed|logged|sign|log|check|turned|switched|opted) (?:in|on)$/i;

export const needsMore = (text: string) => {
  const end = text.trimEnd();
  return OPEN.test(end) || (OPEN_AFTER_WORDS.test(end) && !PHRASE.test(end));
};

export const startsInside = (text: string) => /^\s*\p{Ll}/u.test(text);
export const endsSentence = (text: string) => /[.!?…:]["”’)]*\s*$/.test(text);
export const lettersIn = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

const IRREGULAR: Record<string, string> = {
  people: 'person',
  children: 'child',
  men: 'man',
  women: 'woman',
  feet: 'foot',
  movies: 'movie',
  cookies: 'cookie',
  selfies: 'selfie',
};
const NOT_PLURAL =
  /(?:ss|us|is|ous)$|^(?:was|has|does|as|its|always|less|yes|perhaps|afterwards|towards|sometimes|besides|says|needs|wants|likes|costs|remains|expires|starts|ends|contains|includes|of|ms|vs)$/i;
const FUNCTION_WORD =
  /^(?:a|an|the|and|or|of|to|from|in|on|at|by|for|with|is|are|was|were|has|have|had|will|can|as|if|than|since|until|per)$/i;

/** The word for one of something. Undefined when the word is not a plural. */
export function singular(word: string): string | undefined {
  const known = IRREGULAR[word.toLowerCase()];
  if (known) return known;
  if (word.length < 3 || !/s$/.test(word) || NOT_PLURAL.test(word)) return undefined;
  if (/[^aeiou]ies$/.test(word) && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(?:ch|sh|x|ss|zz)es$/.test(word)) return word.slice(0, -2);
  return word.slice(0, -1);
}

/**
 * What a number counts, in the text right after it: “new messages” in “{count} new messages today”.
 * Undefined when no plural follows.
 */
export function countedNoun(
  after: string,
): { one: string; other: string; rest: string } | undefined {
  const words = /^\s+((?:[\p{L}'’-]+(?:\((?:e?s)\))?\s*){1,4})/u.exec(after)?.[1];
  if (!words) return undefined;
  const list = words.trim().split(/\s+/);
  for (const [index, word] of list.slice(0, 3).entries()) {
    if (FUNCTION_WORD.test(word)) return undefined;
    const optional = /^(.+)\((e?s)\)$/.exec(word);
    const one = optional ? optional[1] : singular(word);
    if (one === undefined) continue;
    const before = list.slice(0, index);
    const other = optional ? `${optional[1]}${optional[2]}` : word;
    const end = after.indexOf(word) + word.length;
    return {
      one: [...before, one].join(' '),
      other: [...before, other].join(' '),
      rest: after.slice(end),
    };
  }
  return undefined;
}

/** Names that people give to a number of things. */
export const isCount = (name: string) =>
  /^(?:n|num|nb|cnt|counts?|quantity|qty)$/i.test(name) ||
  /[a-z](?:Count|Num|Qty)$|_(?:count|num|qty)$/.test(name) ||
  /^(?:num|numberOf|count)[A-Z]|^(?:num|number_of|count)_/.test(name);

/** Names of a value that changes with the gender of a person. */
export const isGender = (name: string) =>
  /^(?:gender|sex|pronouns?|possessive|his_?(?:or_?)?her|he_?(?:or_?)?she|him_?(?:or_?)?her|his|her|he|she|him)$/i.test(
    name.split('.').at(-1)!,
  );
