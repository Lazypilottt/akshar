import { DIGITS, LOCALES } from './generated/cldr';

export type FormatProblem =
  | 'mixed-digits'
  | 'foreign-digits'
  | 'grouping'
  | 'symbol-after'
  | 'date-order'
  | 'date-iso'
  | 'english-month';

export interface FormatIssue {
  problem: FormatProblem;
  /** UTF-16 offsets into the text. */
  start: number;
  end: number;
  found: string;
  /** The same value written the way CLDR describes for the language, when that is certain. */
  expected?: string;
}

const systemOf = new Map(
  Object.entries(DIGITS).flatMap(([system, digits]) =>
    [...digits].map((digit) => [digit, system] as const),
  ),
);
// Urdu text also uses the Arabic digits next to its own.
'٠١٢٣٤٥٦٧٨٩'.split('').forEach((digit) => systemOf.set(digit, 'arab'));

const D = '\\p{Nd}';
/** A number with its separators, or a numeric date. */
const NUMBER = new RegExp(`${D}(?:[${D},.٬٫/-]*${D})?`, 'gu');
const RUPEE = /[₹₨]/u;

const toLatin = (text: string) =>
  text.replace(/\p{Nd}/gu, (digit) => {
    const digits = DIGITS[systemOf.get(digit) ?? ''] ?? '٠١٢٣٤٥٦٧٨٩';
    return String([...digits].indexOf(digit));
  });
const toSystem = (text: string, system: string) =>
  text.replace(/\d/g, (digit) => [...(DIGITS[system] ?? DIGITS['latn']!)][Number(digit)]!);

/** 1234567 to 12,34,567: a group of three at the end, then groups of two. */
export function groupInLakhs(digits: string): string {
  const end = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return rest === '' ? end : `${rest.replace(/\B(?=(\d\d)+$)/g, ',')},${end}`;
}

/** Digit systems a text in this language may use. */
function systemsFor(language: string): Set<string> {
  const locale = LOCALES[language]!;
  const own = [locale.numberingSystem, locale.nativeNumberingSystem, locale.india.numberingSystem];
  return new Set(['latn', ...own, ...(language === 'ur' ? ['arab', 'arabext'] : [])]);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ENGLISH_MONTHS = LOCALES['en']!.months;
const ENGLISH_MONTH = new RegExp(
  `(?<![\\p{L}])(?:${[...ENGLISH_MONTHS.wide, ...ENGLISH_MONTHS.abbreviated, 'Sept'].join('|')})(?![\\p{L}])`,
  'gu',
);

/**
 * Compares the numbers, amounts and dates in a text with the way CLDR writes them for the
 * language as used in India. Reports only what CLDR settles; anything that could also be right,
 * such as 5/6/2026 or a number without separators, is left alone.
 */
export function checkFormats(text: string, language: string): FormatIssue[] {
  const locale = LOCALES[language];
  if (!locale || language === 'en') return [];
  const issues: FormatIssue[] = [];
  const allowed = systemsFor(language);

  for (const match of text.matchAll(NUMBER)) {
    const found = match[0];
    const start = match.index;
    const end = start + found.length;
    const systems = [...new Set([...found].flatMap((char) => systemOf.get(char) ?? []))];
    const latin = toLatin(found);
    const issue = (problem: FormatProblem, expected?: string) =>
      issues.push({ problem, start, end, found, ...(expected !== undefined && { expected }) });

    if (systems.length > 1) {
      const own = systems.find((system) => system !== 'latn' && allowed.has(system)) ?? 'latn';
      issue('mixed-digits', toSystem(latin, own));
    } else if (!allowed.has(systems[0]!)) {
      issue('foreign-digits', toSystem(latin, locale.india.numberingSystem));
    }
    const system = systems.length === 1 ? systems[0]! : 'latn';

    // Two groups of three, or one after three digits: 1,234,567 and 145,000.
    const grouped = /^(\d{1,3}(?:[,٬]\d{3})+)(\.\d+)?$/.exec(latin);
    const digits = grouped?.[1]!.replace(/\D/g, '') ?? '';
    // CLDR groups Kannada and Urdu in thousands, so both ways are accepted there.
    const lakhs = locale.india.decimalPattern.startsWith('#,##,##0');
    if (grouped && digits.length > 5 && lakhs) {
      issue('grouping', toSystem(groupInLakhs(digits), system) + (grouped[2] ?? ''));
    }

    // Every pattern for India has the rupee sign in front.
    const after = /^\s*[₹₨]/u.exec(text.slice(end));
    if (after && !RUPEE.test(text.slice(0, start).trimEnd().slice(-1))) {
      const sign = after[0].trim();
      issues.push({
        problem: 'symbol-after',
        start,
        end: end + after[0].length,
        found: text.slice(start, end + after[0].length),
        expected: `${sign}${found}`,
      });
    }

    const iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(latin);
    if (iso && Number(iso[2]) <= 12) {
      issue(
        'date-iso',
        writeDate(Number(iso[1]), Number(iso[2]), Number(iso[3]), language, system),
      );
    }
    const numeric = /^(\d\d?)([/.-])(\d\d?)\2(\d{4}|\d\d)$/.exec(latin);
    // Only certain when the second number cannot be a month.
    if (
      numeric &&
      Number(numeric[1]) <= 12 &&
      Number(numeric[3]) > 12 &&
      Number(numeric[3]) <= 31
    ) {
      const [, month, separator, day, year] = numeric;
      issue('date-order', toSystem([day, month, year].join(separator), system));
    }
  }

  for (const match of text.matchAll(ENGLISH_MONTH)) {
    const start = match.index;
    const end = start + match[0].length;
    // Next to a day or a year; "May" and "March" are also other words.
    if (
      !/\p{Nd}[\s,.-]*$/u.test(text.slice(0, start)) &&
      !/^[\s,.-]*\p{Nd}/u.test(text.slice(end))
    ) {
      continue;
    }
    const wide = ENGLISH_MONTHS.wide.indexOf(match[0]);
    const short = ENGLISH_MONTHS.abbreviated.findIndex((name) => match[0].startsWith(name));
    issues.push({
      problem: 'english-month',
      start,
      end,
      found: match[0],
      expected: wide >= 0 ? locale.months.wide[wide]! : locale.months.abbreviated[short]!,
    });
  }

  if (locale.dateFormats['long']!.startsWith('d')) {
    const names = [...locale.months.wide, ...locale.months.abbreviated].map(escape);
    const monthFirst = new RegExp(
      `(?<![\\p{L}\\p{M}])(${names.join('|')})\\s+(${D}{1,2}),?\\s+(${D}{4})`,
      'gu',
    );
    for (const match of text.matchAll(monthFirst)) {
      issues.push({
        problem: 'date-order',
        start: match.index,
        end: match.index + match[0].length,
        found: match[0],
        expected: `${match[2]} ${match[1]} ${match[3]}`,
      });
    }
  }
  return issues.sort((a, b) => a.start - b.start);
}

function writeDate(year: number, month: number, day: number, language: string, system: string) {
  const { dateFormats, months } = LOCALES[language]!;
  return toSystem(
    dateFormats['long']!.replace(/y|MMMM|d/g, (part) =>
      part === 'y' ? String(year) : part === 'd' ? String(day) : months.wide[month - 1]!,
    ),
    system,
  );
}
