import type { MessageKey, Translate } from '../i18n';
import { changedKeys, type Step, type Syllable } from './layout';

/** Says in plain words what happens in each step. */

const MARK = /\p{M}/u;
const JOINERS: Record<string, string> = { '\u200c': 'ZWNJ', '\u200d': 'ZWJ' };
/** A mark cannot stand alone, so it gets the circle that people know from character tables. */
export const showCharacter = (char: string) =>
  JOINERS[char] ?? (MARK.test(char) ? `\u25cc${char}` : char);
export const showSyllable = (text: string) => (/^\p{M}/u.test(text) ? `\u25cc${text}` : text);
export const codeOf = (char: string) =>
  `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;

/** The rules for the shapes at the start, in the middle and at the end of a word. */
const FORMS = ['isol', 'fina', 'fin2', 'fin3', 'medi', 'med2', 'init'];
const RULES = [
  ...['nukt', 'akhn', 'rphf', 'rkrf', 'pref', 'blwf', 'abvf', 'half', 'pstf', 'vatu', 'cjct'],
  ...['init', 'pres', 'abvs', 'blws', 'psts', 'haln', 'ccmp', 'locl'],
] as const;
type Rule = `rule.${(typeof RULES)[number] | 'forms' | 'other'}`;

function ruleOf({ rules = [] }: Step, isArabic: boolean): Rule {
  if (isArabic && rules.some((rule) => FORMS.includes(rule))) return 'rule.forms';
  const known = RULES.find((rule) => rules.includes(rule));
  return known ? `rule.${known}` : 'rule.other';
}

export interface Words {
  title: string;
  text: string;
  /** The names of the rules in the font. */
  rules: string[];
}

/** Keeps the direction of a quoted text from changing the sentence around it. */
export const isolate = (text: string) => `\u2068${text}\u2069`;

const list = (parts: string[]) => new Intl.ListFormat('en').format(parts);

export function describeStep(t: Translate, syllable: Syllable, index: number): Words {
  const { steps, characters } = syllable;
  const step = steps[index]!;
  const before = steps[index - 1]?.glyphs ?? [];
  const nameOf = ({ of }: { of: number[] }) => {
    if (of.length === 0) return '\u25cc';
    const parts = of.map((at) => showCharacter(characters[at]!.char));
    return isolate(parts.join('\u2009+\u2009'));
  };
  const say = (key: MessageKey, text: string): Words => ({ title: t(key), text, rules: [] });
  const changed = changedKeys(syllable, index);
  const isArabic = syllable.script === 'Arab';

  switch (step.kind) {
    case 'characters':
      return say('step.characters', t('step.charactersText', { n: characters.length }));
    case 'split': {
      const [parts] = Map.groupBy(
        step.glyphs.filter(({ key }) => changed.has(key)),
        ({ from }) => from[0]!,
      );
      const [parent, made] = parts!;
      const name = nameOf(before.find(({ key }) => key === parent)!);
      return say('step.split', t('step.splitText', { name, n: made.length }));
    }
    case 'combine': {
      const made = step.glyphs.find(({ key }) => changed.has(key))!;
      const parts = made.of.map((at) => showCharacter(characters[at]!.char));
      return say('step.combine', t('step.combineText', { names: list(parts) }));
    }
    case 'syllable':
      return isArabic
        ? say('step.joined', t('step.joinedText'))
        : say('step.syllable', t('step.syllableText'));
    case 'circle':
      return say('step.circle', t('step.circleText'));
    case 'reorder': {
      const sentences = step.glyphs.flatMap((glyph, at) => {
        if (!changed.has(glyph.key)) return [];
        const name = nameOf(glyph);
        if (at === 0) return [t('step.toFront', { name })];
        if (at === step.glyphs.length - 1) return [t('step.toEnd', { name })];
        return [t('step.toMiddle', { name, other: nameOf(step.glyphs[at - 1]!) })];
      });
      return say('step.reorder', [...sentences, t('step.reorderText')].join(' '));
    }
    case 'substitute': {
      const rule = ruleOf(step, isArabic);
      const text = [...changesOf(t, step, before, changed, nameOf), t(`${rule}.text`)].join(' ');
      return { title: t(rule), text, rules: step.rules ?? [] };
    }
    case 'place': {
      const names = characters
        .filter(({ missing }) => missing)
        .map(({ char }) => isolate(showCharacter(char)));
      const boxes = { names: list(names), n: names.length };
      return say('step.place', names.length > 0 ? t('step.boxesText', boxes) : t('step.placeText'));
    }
  }
}

/** What a rule did: joined shapes, drew one as several, or changed how one looks. */
function changesOf(
  t: Translate,
  step: Step,
  before: Step['glyphs'],
  changed: Set<number>,
  nameOf: (glyph: { of: number[] }) => string,
): string[] {
  const made = step.glyphs.filter(({ key }) => changed.has(key));
  if (made.length > 2) return [t('step.manyChange', { n: made.length })];
  const parentOf = (key: number) => before.find((glyph) => glyph.key === key)!;
  const sentences = new Set<string>();
  for (const glyph of made) {
    const parents = glyph.from.map(parentOf);
    const [only] = parents;
    const heirs = made.filter(({ from }) => from.some((key) => glyph.from.includes(key)));
    if (parents.length > 1) {
      sentences.add(t('step.join', { names: list(parents.map(nameOf)) }));
    } else if (only) {
      sentences.add(
        heirs.length > 1
          ? t('step.divide', { name: nameOf(only), n: heirs.length })
          : t('step.change', { name: nameOf(only) }),
      );
    }
  }
  return [...sentences];
}
