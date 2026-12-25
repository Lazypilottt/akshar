/**
 * Prepares stress text:
 *
 * - data/expansion.json: how much wider translations are than English, measured on the interface
 *   texts of MediaWiki with the Noto Sans fonts. Only the ratios are kept, not the texts.
 * - packages/pseudo/src/generated/tables.ts: the same ratios, the widths of Latin letters, and
 *   the hardest syllables of every language with their widths.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INK, LANGUAGES, syllables, type Language } from '@akshar/script';
import { Font, textWidth } from '@akshar/script/shape';
import { emit, readCache, root } from './lib';
import { VERSIONS } from './sources';

/** Buckets by the number of characters in English: up to 5, up to 10, and so on. */
const LENGTHS = [5, 10, 20, 40, Infinity];

const fontOf = (family: string) =>
  new Font(readFileSync(join(root, `data/cache/fonts/${family.replaceAll(' ', '')}-Regular.ttf`)));
/** Comes first in the font lists of most apps, so spaces and punctuation are taken from it. */
const latin = fontOf('Noto Sans');
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

// 1. How wide translations are.

const messagesOf = (code: string) =>
  JSON.parse(readCache(`corpus/mediawiki/${code}.json`)) as Record<string, unknown>;
/** Texts without wiki markup, placeholders and line breaks, which readers never see like that. */
const isPlain = (text: unknown): text is string =>
  typeof text === 'string' && /\p{L}/u.test(text) && !/[{}[\]<>&$|\n=*#_~]|\/\/|''/.test(text);
const english = Object.entries(messagesOf('en')).filter(
  (entry): entry is [string, string] => !entry[0].startsWith('@') && isPlain(entry[1]),
);

function percentile(values: number[], share: number): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length * share)]!;
}

function expansionOf({ code }: Language, font: Font) {
  const messages = messagesOf(code);
  const ratios = LENGTHS.map((): number[] => []);
  const words: number[] = [];
  for (const [key, source] of english) {
    const text = messages[key];
    if (!isPlain(text) || text === source) continue;
    const width = textWidth(text, [latin, font], code);
    if (width === undefined) continue;
    ratios[LENGTHS.findIndex((most) => source.length <= most)]!.push(
      width / textWidth(source, [latin], 'en')!,
    );
    for (const word of text.split(/\s+/)) words.push(textWidth(word, [latin, font], code)!);
  }
  return {
    /** Median and 90th percentile of the ratio per bucket, with the number of texts. */
    ratios: ratios.map((list) => ({
      texts: list.length,
      half: round(percentile(list, 0.5)),
      most: round(percentile(list, 0.9)),
    })),
    word: { half: round(percentile(words, 0.5)), most: round(percentile(words, 0.9)) },
  };
}

// 2. Hard syllables.

/** Consonants, vowel signs and signs for a nasal or a breath, as each language uses them. */
const LETTERS: Record<string, { consonants: string; vowels: string; signs: string }> = {
  hi: { consonants: 'कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह', vowels: 'ािीुूृेैोौ', signs: 'ंँः' },
  mr: { consonants: 'कखगघङचछजझञटठडढणतथदधनपफबभमयरलळवशषसह', vowels: 'ािीुूृेैोौॅॉ', signs: 'ंः' },
  bn: { consonants: 'কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ', vowels: 'ািীুূৃেৈোৌ', signs: 'ংঁঃ' },
  as: { consonants: 'কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযৰলৱশষসহ', vowels: 'ািীুূৃেৈোৌ', signs: 'ংঁঃ' },
  pa: { consonants: 'ਕਖਗਘਙਚਛਜਝਞਟਠਡਢਣਤਥਦਧਨਪਫਬਭਮਯਰਲਵਸਹ', vowels: 'ਾਿੀੁੂੇੈੋੌ', signs: 'ੰਂੱ' },
  gu: { consonants: 'કખગઘઙચછજઝઞટઠડઢણતથદધનપફબભમયરલળવશષસહ', vowels: 'ાિીુૂૃેૈોૌૅૉ', signs: 'ંઃ' },
  or: { consonants: 'କଖଗଘଙଚଛଜଝଞଟଠଡଢଣତଥଦଧନପଫବଭମଯରଲଳଶଷସହ', vowels: 'ାିୀୁୂୃେୈୋୌ', signs: 'ଂଁଃ' },
  ta: { consonants: 'கஙசஞடணதநபமயரலவழளறனஜஷஸஹ', vowels: 'ாிீுூெேைொோௌ', signs: '' },
  te: { consonants: 'కఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరలళవశషసహ', vowels: 'ాిీుూృెేైొోౌ', signs: 'ంః' },
  kn: { consonants: 'ಕಖಗಘಙಚಛಜಝಞಟಠಡಢಣತಥದಧನಪಫಬಭಮಯರಲಳವಶಷಸಹ', vowels: 'ಾಿೀುೂೃೆೇೈೊೋೌ', signs: 'ಂಃ' },
  ml: { consonants: 'കഖഗഘങചഛജഝഞടഠഡഢണതഥദധനപഫബഭമയരലളഴവശഷസഹറ', vowels: 'ാിീുൂൃെേൈൊോൌ', signs: 'ംഃ' },
  // Only letters that join on both sides, and an end that most words of Urdu do not have.
  ur: { consonants: 'بپتٹثجچحخسشصضطظعغفقکگلمنہھی', vowels: 'ڑژڈذظضغثٹ', signs: '' },
};
const VIRAMA: Record<string, string> = {
  ...{ Deva: '्', Beng: '্', Guru: '੍', Gujr: '્', Orya: '୍' },
  ...{ Taml: '்', Telu: '్', Knda: '್', Mlym: '്' },
};
/** Syllables per language in the table, spread evenly over all widths. */
const WIDTH_STEP = 0.08;
const PER_STEP = 4;

/** Every syllable that the hardest combinations of letters can make. */
function* candidates({ code, script }: Language): Generator<string> {
  const { consonants, vowels, signs } = LETTERS[code]!;
  if (script === 'Arab') {
    // Joined letters, two to five, that end in a rare one. A fixed sequence replaces chance.
    let state = 7;
    const next = (letters: string) => {
      state = (state * 48271) % 2147483647;
      return letters[state % letters.length]!;
    };
    for (let i = 0; i < 6000; i++) {
      const middle = Array.from({ length: 1 + (i % 4) }, () => next(consonants)).join('');
      yield middle + next(vowels);
    }
    return;
  }
  const virama = VIRAMA[script]!;
  const ends = ['', ...vowels, ...Array.from(signs, (sign) => `${vowels[2]}${sign}`)];
  for (const consonant of consonants) for (const end of ends) yield consonant + end;
  if (script === 'Taml') {
    for (const end of ends) yield `க${virama}ஷ${end}`;
    return;
  }
  // In Gurmukhi only three letters go below others.
  const lower = script === 'Guru' ? 'ਹਰਵ' : consonants;
  const some = [...ends].filter((_, index) => index % 3 === 0);
  for (const first of consonants) {
    for (const second of lower) for (const end of some) yield first + virama + second + end;
  }
}

function hardSyllables(language: Language, font: Font): [text: string, width: number][] {
  const { code, script } = language;
  const virama = VIRAMA[script];
  // The width of a syllable depends on its neighbours in some fonts, so it is measured inside.
  const frame = script === 'Arab' ? ' ' : LETTERS[code]!.consonants[0]!;
  const empty = textWidth(frame + frame, [latin, font], code)!;
  const found: { text: string; width: number; height: number }[] = [];
  for (const text of candidates(language)) {
    if (syllables(text).length !== 1) continue;
    const glyphs = font.shape(text, { script, language: code });
    const clean = glyphs.every(({ id }) => id !== 0 && !font.isDottedCircle(id));
    // A virama that stays visible means that the font has no shape for these letters together.
    const joined = script === 'Arab' || !text.includes(virama!) || glyphs.length < text.length;
    if (!clean || !joined) continue;
    const inks = glyphs.flatMap(({ id, y }) => {
      const ink = font.ink(id);
      return ink ? [{ top: ink.top + y, bottom: ink.bottom + y }] : [];
    });
    const top = Math.max(...inks.map((ink) => ink.top));
    const bottom = Math.min(...inks.map((ink) => ink.bottom));
    // Not taller than nineteen of twenty real words, or a design that is fine would look broken.
    if (top > INK[script]!.above || -bottom > INK[script]!.below) continue;
    const height = top - bottom;
    const width = textWidth(frame + text + frame, [latin, font], code)! - empty;
    if (width > 0.15) found.push({ text, width: round(width, 3), height });
  }
  // In every step of width the tallest ones, which are the most likely to be cut off, and each
  // with another ending.
  const steps = Map.groupBy(found, ({ width }) => Math.floor(width / WIDTH_STEP));
  return [...steps]
    .sort(([a], [b]) => a - b)
    .flatMap(([, list]) => {
      const tallest = new Map<string, (typeof list)[number]>();
      for (const item of list.toSorted((a, b) => b.height - a.height)) {
        const ending = item.text.at(-1)!;
        if (!tallest.has(ending)) tallest.set(ending, item);
      }
      return [...tallest.values()].slice(0, PER_STEP);
    })
    .map(({ text, width }) => [text, width]);
}

// 3. The files.

const tables = LANGUAGES.map((language) => {
  const font = fontOf(language.font);
  return {
    code: language.code,
    expansion: expansionOf(language, font),
    syllables: hardSyllables(language, font),
  };
});
const expansion = {
  about:
    'Width of a translation divided by the width of the English text, by the length of the English text in characters. half: median. most: nine of ten translations are not wider. word: widths of single words in units of the font size.',
  corpus: `MediaWiki ${VERSIONS.mediawiki}, interface texts`,
  fonts: `Noto Sans, ${VERSIONS.noto}`,
  lengths: LENGTHS.map((most) => (most === Infinity ? null : most)),
  languages: Object.fromEntries(tables.map(({ code, expansion }) => [code, expansion])),
};
emit('data/expansion.json', `${JSON.stringify(expansion, null, 2)}\n`);

const latinWidths = Array.from({ length: 0x17f - 0x20 }, (_, i) => String.fromCodePoint(i + 0x20))
  .concat([...'–—‘’“”•…₹€™'])
  .filter((char) => /[^\p{C}]/u.test(char))
  .map((char) => [char, Math.round(textWidth(char, [latin], 'en')! * 1000)] as const);
let out = '// Generated by scripts/gen-pseudo.ts. Do not edit.\n\n';
out += '/** Greatest length of an English text in each bucket. */\n';
out += `export const LENGTHS = [${LENGTHS.join(', ')}] as const;\n\n`;
out += '/** Widths of characters in Noto Sans, in thousandths of the font size. */\n';
out += `export const LATIN: Readonly<Record<string, number>> = ${JSON.stringify(Object.fromEntries(latinWidths))};\n\n`;
out += `export interface Table {\n  /** Median and 90th percentile of the ratio to English, per bucket. */\n`;
out += `  ratios: readonly (readonly [half: number, most: number])[];\n`;
out += `  /** Median and 90th percentile of the width of a word. */\n  word: readonly [half: number, most: number];\n`;
out += `  /** Syllables, and joined letters for Urdu, with their widths. */\n  syllables: readonly (readonly [text: string, width: number])[];\n}\n\n`;
out += 'export const TABLES: Readonly<Record<string, Table>> = {\n';
for (const { code, expansion: found, syllables: list } of tables) {
  out += `  ${code}: {\n`;
  out += `    ratios: ${JSON.stringify(found.ratios.map(({ half, most }) => [half, most]))},\n`;
  out += `    word: [${found.word.half}, ${found.word.most}],\n`;
  out += `    syllables: ${JSON.stringify(list)},\n  },\n`;
}
out += '};\n';
emit('packages/pseudo/src/generated/tables.ts', out);
if (!process.argv.includes('--check')) {
  for (const { code, syllables: list } of tables) {
    const widths = list.map(([, width]) => width);
    console.log(
      `${code}: ${list.length} syllables, ${Math.min(...widths)} to ${Math.max(...widths)} em: ${list
        .map(([text]) => text)
        .join(' ')}`,
    );
  }
}
