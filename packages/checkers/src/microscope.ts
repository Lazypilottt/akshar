/**
 * Writes down how the fonts of the app build the syllables that a finding quotes, for the
 * Microscope in the report. A report never holds the fonts themselves, only the outlines that the
 * steps show.
 */
import {
  SCHEMA_VERSION,
  type CharacterRole,
  type Finding,
  type Shaping,
} from '@akshar/capture/schema';
import { isLetterScript, scriptOf, syllabicCategoryOf, syllables } from '@akshar/script';
import type { Font } from '@akshar/script/shape';
import type { Typeset, UsedFont } from './typeset';

const ROLES: Record<string, CharacterRole> = {
  Consonant: 'consonant',
  Consonant_Dead: 'consonant',
  Consonant_With_Stacker: 'consonant',
  Consonant_Preceding_Repha: 'consonant',
  Consonant_Prefixed: 'consonant',
  Consonant_Medial: 'consonant',
  Consonant_Placeholder: 'consonant',
  Consonant_Final: 'consonant',
  Vowel_Independent: 'vowel',
  Vowel_Dependent: 'vowel-sign',
  Vowel: 'vowel-sign',
  Virama: 'virama',
  Pure_Killer: 'virama',
  Nukta: 'nukta',
  Joiner: 'joiner',
  Non_Joiner: 'joiner',
  Number: 'other',
};

export function roleOf(char: string): CharacterRole {
  const known = ROLES[syllabicCategoryOf(char.codePointAt(0)!) ?? ''];
  return known ?? (/\p{M}/u.test(char) ? 'mark' : /\p{L}/u.test(char) ? 'letter' : 'other');
}

/** The syllables with letters or signs of an Indian script. */
const lettersOf = (text: string) =>
  syllables(text)
    .filter((part) => Array.from(part.text).some(isLetter))
    // A mark without a letter forms a cluster with the space before it (UAX #29, GB9).
    .map((part) => ({ text: part.text.trimStart(), start: part.start }));
const isLetter = (char: string) => /[\p{L}\p{M}]/u.test(char) && isLetterScript(scriptOfChar(char));

/** Rounds a place to a ten-thousandth of the font size. */
const tidy = (value: number) => Math.round(value * 1e4) / 1e4 + 0;

export class Microscope {
  readonly #file: Omit<Shaping, 'findings'>;
  readonly #findings: Shaping['findings'] = {};
  readonly #fonts = new Map<Font, number>();
  readonly #shapes = new Map<string, number>();
  readonly #syllables = new Map<string, number>();

  constructor(language: string) {
    this.#file = {
      ...{ schemaVersion: SCHEMA_VERSION, language },
      ...{ fonts: [], shapes: [], syllables: [] },
    };
  }

  /** Adds the syllables of a finding. */
  add(finding: Finding, layout: Typeset): void {
    const { syllable, shown } = finding.message.params;
    const found = lettersOf(layout.text.text).flatMap((part) => {
      // Of a syllable that is cut or broken in two, the text has only a part. Both are worth a look.
      const isPart = part.text === shown && typeof syllable === 'string';
      const isWhole = !isPart || layout.text.text.includes(syllable);
      return isWhole ? [part] : [part, { ...part, text: syllable }];
    });
    if (found.length === 0) return;
    const isMissing = (part: string) => Array.from(part).some((c) => layout.missing.includes(c));
    const parts = found.map(({ text, start: at }) => {
      const piece = layout.pieces.find(({ start, end }) => start <= at && at < end);
      const used = piece?.font ?? layout.fontFor(text) ?? (isMissing(text) && layout.first);
      return this.#syllable(text, used || undefined, layout.text.lang);
    });
    const listed = [...new Set(parts)];
    const texts = found.map(({ text }) => text);
    const start = listed.indexOf(parts[this.#mostImportant(finding, texts, parts, isMissing)]!);
    this.#findings[finding.id] = { syllables: listed, start };
  }

  get isEmpty() {
    return this.#file.syllables.length === 0;
  }

  toJSON(): Shaping {
    return { ...this.#file, findings: this.#findings };
  }

  #syllable(text: string, used: UsedFont | undefined, language: string): number {
    const font = used && this.#font(used);
    const name = `${text} ${font}`;
    const known = this.#syllables.get(name);
    if (known !== undefined) return known;
    const script = Array.from(text, scriptOfChar).find(isLetterScript)!;
    const steps = used ? used.font.trace(text, { script, language }) : [];
    const boxes = (steps.at(-1)?.glyphs ?? []).filter(({ id }) => id === 0).flatMap(({ of }) => of);
    const index = this.#file.syllables.push({
      text,
      script,
      characters: Array.from(text, (char, at) => ({
        ...{ char, role: roleOf(char) },
        ...(boxes.includes(at) && { missing: true as const }),
      })),
      ...(font !== undefined && { font }),
      steps: steps.map(({ kind, rules, glyphs }) => ({
        kind,
        ...(rules && { rules }),
        glyphs: glyphs.map((glyph) => {
          const shape = this.#shape(used!.font, font!, glyph.id);
          return {
            ...{ key: glyph.key, from: glyph.from, of: glyph.of },
            ...(shape !== undefined && { shape }),
            ...(glyph.x !== undefined && { x: tidy(glyph.x), y: tidy(glyph.y!) }),
          };
        }),
      })),
    });
    this.#syllables.set(name, index - 1);
    return index - 1;
  }

  #font({ font, family, source }: UsedFont): number {
    const known = this.#fonts.get(font);
    if (known !== undefined) return known;
    const { unitsPerEm } = font.outline(0);
    const index = this.#file.fonts.push({ family, source, unitsPerEm }) - 1;
    this.#fonts.set(font, index);
    return index;
  }

  /** The index of an outline. Undefined for joiners, which have none. */
  #shape(font: Font, index: number, glyph: number): number | undefined {
    const name = `${index} ${glyph}`;
    const known = this.#shapes.get(name);
    if (known !== undefined) return known;
    const { path } = font.outline(glyph);
    const area = pathArea(path);
    if (!area) return undefined;
    const added = this.#file.shapes.push({ font: index, path, ink: area }) - 1;
    this.#shapes.set(name, added);
    return added;
  }

  /** The syllable to show first: the one with the problem, or the one with the most to see. */
  #mostImportant(
    finding: Finding,
    found: string[],
    parts: number[],
    isMissing: (part: string) => boolean,
  ): number {
    const { syllable, shown, sign, typed, edge } = finding.message.params;
    for (const wanted of [syllable, shown, sign, typed]) {
      if (typeof wanted !== 'string') continue;
      const same = found.indexOf(wanted);
      const at = same < 0 ? found.findIndex((part) => part.includes(wanted)) : same;
      if (at >= 0) return at;
    }
    if (finding.class === 'missing-glyphs' && found.some(isMissing)) {
      return found.findIndex(isMissing);
    }
    const weight = parts.map((index) => {
      const { steps, characters } = this.#file.syllables[index]!;
      // A font without the rules of a script fails where letters should join.
      if (finding.class === 'shaping') return characters.length;
      if (finding.class === 'clipping') return this.#reach(steps.at(-1)?.glyphs ?? [], edge);
      return steps.length + characters.length / 100;
    });
    return weight.indexOf(Math.max(...weight));
  }

  /** How far a syllable reaches over the edge that cuts it, in font sizes. */
  #reach(glyphs: Shaping['syllables'][number]['steps'][number]['glyphs'], edge: unknown): number {
    const ends = glyphs.flatMap(({ shape, y = 0 }) => {
      if (shape === undefined) return [];
      const { font, ink } = this.#file.shapes[shape]!;
      const { unitsPerEm } = this.#file.fonts[font]!;
      return [{ below: -y - ink[1] / unitsPerEm, above: y + ink[3] / unitsPerEm }];
    });
    const above = Math.max(0, ...ends.map((end) => end.above));
    const below = Math.max(0, ...ends.map((end) => end.below));
    return edge === 'top' ? above : edge === 'bottom' ? below : above + below;
  }
}

const scriptOfChar = (char: string) => scriptOf(char.codePointAt(0)!);

/** The area of an outline, from its points. A curve never leaves the area of its points. */
function pathArea(path: string): [number, number, number, number] | undefined {
  const points = Array.from(path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g), ([, x, y]) => [+x!, +y!]);
  if (points.length === 0) return undefined;
  const xs = points.map(([x]) => x!);
  const ys = points.map(([, y]) => y!);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
