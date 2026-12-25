/**
 * Lays text out with HarfBuzz, the library that joins letters in Chromium and Firefox. This is a
 * separate entry point because it loads WebAssembly. It works in Node and in browsers.
 */
import * as hb from 'harfbuzzjs';
import { BROKEN_VOWELS } from './generated/unicode';
import { graphemes, syllables } from './segment';
import { readSteps, type Step, type TraceEntry } from './trace';
import { scriptOf, scriptsOf, syllabicCategoryOf } from './unicode';

export type { Step, StepGlyph, StepKind } from './trace';

const DOTTED_CIRCLE = 0x25cc;
/** HarfBuzz's index for the rules that hold for every language. */
const DEFAULT_LANGUAGE = 0xffff;

export interface Glyph {
  /** Index of the glyph in the font. 0 means that the font has none, and draws a box. */
  id: number;
  /** UTF-16 offset of the first character it stands for. Glyphs of a conjunct share one. */
  start: number;
  /** Position of its origin and its advance, in units of the font size. y points up. */
  x: number;
  y: number;
  advance: number;
}

/** The area that a glyph paints, relative to its origin, in units of the font size. y points up. */
export interface Ink {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The OpenType tags of the scripts, newest first. A font may have rules under either tag. */
const SHAPING_TAGS: Record<string, string[]> = {
  Deva: ['dev3', 'dev2', 'deva'],
  Beng: ['bng3', 'bng2', 'beng'],
  Guru: ['gur3', 'gur2', 'guru'],
  Gujr: ['gjr3', 'gjr2', 'gujr'],
  Orya: ['ory3', 'ory2', 'orya'],
  Taml: ['tml3', 'tml2', 'taml'],
  Telu: ['tel3', 'tel2', 'telu'],
  Knda: ['knd3', 'knd2', 'knda'],
  Mlym: ['mlm3', 'mlm2', 'mlym'],
  Arab: ['arab'],
};

/** The OpenType features that join letters. A font for a script needs at least one of them. */
const INDIC_JOINING = 'akhn rphf rkrf blwf half vatu pstf cjct pres abvs blws psts haln'.split(' ');
const ARABIC_JOINING = ['init', 'medi', 'fina'];

export interface ShapeOptions {
  /** ISO 15924 code of the letters. */
  script: string;
  /** BCP 47 language tag. Some fonts have other shapes for Marathi than for Hindi. */
  language: string;
  /** Part of the text to lay out. The rest decides how the letters at its ends join. */
  start?: number;
  end?: number;
}

/** One font file in TrueType or OpenType format. Fonts from the web are unpacked by readFont. */
export class Font {
  readonly #face: hb.Face;
  readonly #font: hb.Font;
  readonly #characters: Set<number>;
  readonly #ink = new Map<number, Ink | undefined>();

  constructor(data: Uint8Array, weight?: number) {
    this.#face = new hb.Face(new hb.Blob(data));
    this.#font = new hb.Font(this.#face);
    this.#characters = new Set(this.#face.collectUnicodes());
    if (this.#characters.size === 0) throw new Error('This is not a font file.');
    const axis = this.#face.getAxisInfos()['wght'];
    if (axis && weight !== undefined) {
      const value = Math.min(Math.max(weight, axis.min), axis.max);
      this.#font.setVariations([new hb.Variation('wght', value)]);
    }
  }

  get postScriptName(): string {
    return this.#face.getName(6, 'en');
  }

  /** Every character that the font has a glyph for. */
  get characters(): number[] {
    return [...this.#characters];
  }

  /** Whether the font has a glyph for a character. Invisible characters need none. */
  has(codePoint: number): boolean {
    return this.#characters.has(codePoint) || isInvisible(codePoint);
  }

  /** Whether the font has rules for joining the letters of a script. True for other scripts. */
  joins(script: string): boolean {
    const tags = SHAPING_TAGS[script];
    if (!tags) return true;
    const needed = script === 'Arab' ? ARABIC_JOINING : INDIC_JOINING;
    return this.#face.getTableScriptTags('GSUB').some((tag, index) => {
      if (!tags.includes(tag)) return false;
      const features = this.#face.getLanguageFeatureTags('GSUB', index, DEFAULT_LANGUAGE);
      return features.some((feature) => needed.includes(feature));
    });
  }

  shape(text: string, options: ShapeOptions): Glyph[] {
    const buffer = fill(text, options);
    hb.shape(this.#font, buffer);
    return this.#read(buffer);
  }

  /**
   * How the glyphs of a syllable come about, step by step, from what HarfBuzz reports while it
   * works. The last step has the same glyphs as `shape`, without those that paint nothing.
   */
  trace(text: string, options: Omit<ShapeOptions, 'start' | 'end'>): Step[] {
    const buffer = fill(text, options);
    const entries = hb.shapeWithTrace(this.#font, buffer, [], 0, hb.TracePhase.DONT_STOP);
    const { place } = readSteps(entries as unknown as TraceEntry[], text, {
      glyph: (codePoint) => this.#font.glyph(codePoint) ?? 0,
      look: (glyph) => (glyph < 0 || this.ink(glyph) ? this.outline(glyph).path : ''),
      isCircle: (glyph) => this.isDottedCircle(glyph),
      isInvisible,
    });
    return place(this.#read(buffer), options.script === 'Arab');
  }

  #read(buffer: hb.Buffer): Glyph[] {
    const positions = buffer.getGlyphPositions();
    let x = 0;
    return buffer.getGlyphInfos().map(({ codepoint, cluster }, index) => {
      const { xAdvance, xOffset, yOffset } = positions[index]!;
      const em = this.#face.upem;
      const glyph = { id: codepoint, start: cluster, x: x + xOffset / em, y: yOffset / em };
      x += xAdvance / em;
      return { ...glyph, advance: xAdvance / em };
    });
  }

  /** The painted area of a glyph. Undefined for spaces. */
  ink(glyph: number): Ink | undefined {
    if (this.#ink.has(glyph)) return this.#ink.get(glyph);
    const extents = this.#font.glyphExtents(glyph);
    const em = this.#face.upem;
    const ink =
      extents && extents.width !== 0
        ? {
            left: extents.xBearing / em,
            right: (extents.xBearing + extents.width) / em,
            top: extents.yBearing / em,
            bottom: (extents.yBearing + extents.height) / em,
          }
        : undefined;
    this.#ink.set(glyph, ink);
    return ink;
  }

  /**
   * The outline of a glyph as an SVG path in font units, with y pointing up. For a negative number
   * it is that of a character on its own, as in the steps of `trace`.
   */
  outline(glyph: number): { path: string; unitsPerEm: number } {
    const unitsPerEm = this.#face.upem;
    if (glyph >= 0) return { path: this.#font.glyphToPath(glyph), unitsPerEm };
    const character = String.fromCodePoint(-glyph);
    const script = scriptOf(-glyph);
    const path = this.shape(character, { script, language: '' })
      .map(({ id, x, y }) => {
        const move = (value: string, by: number) => String(Math.round(Number(value) + by));
        return this.#font
          .glyphToPath(id)
          .replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, left: string, up: string) =>
            [move(left, x * unitsPerEm), move(up, y * unitsPerEm)].join(','),
          );
      })
      .join('');
    return { path, unitsPerEm };
  }

  /** Whether a glyph is the dotted circle that HarfBuzz puts under a mark without a letter. */
  isDottedCircle(glyph: number): boolean {
    return glyph !== 0 && glyph === this.#font.glyph(DOTTED_CIRCLE);
  }
}

function fill(text: string, options: ShapeOptions): hb.Buffer {
  const { script, language, start = 0, end = text.length } = options;
  const buffer = new hb.Buffer();
  buffer.addText(text, start, end - start);
  buffer.setScript(script);
  buffer.setLanguage(language);
  buffer.setDirection(script === 'Arab' ? hb.Direction.RTL : hb.Direction.LTR);
  return buffer;
}

/** Joiners, direction marks and variation selectors: drawn as nothing when a font lacks them. */
export const isInvisible = (codePoint: number) =>
  /[\p{Default_Ignorable_Code_Point}\n\t]/u.test(String.fromCodePoint(codePoint));

/** A part of a text that one font draws in one script. */
export interface Piece<F> {
  start: number;
  end: number;
  script: string;
  /** Undefined when no font has the characters, so that the reader sees boxes. */
  font: F | undefined;
}

/**
 * Splits a text the way browsers do before they shape it: by script, and by the first font that
 * has all characters of a syllable. `choose` picks that font for one syllable.
 */
export function pieces<F>(text: string, choose: (syllable: string) => F | undefined): Piece<F>[] {
  const found: Piece<F>[] = [];
  const letters = [...text].map((char) => scriptOf(char.codePointAt(0)!));
  // Digits and punctuation belong to the script before them, or at the start to the one after.
  let script = letters.find((code) => !isShared(code)) ?? 'Zyyy';
  for (const { text: part, start, end } of syllables(text)) {
    const first = part.codePointAt(0)!;
    const own = [...part].map((char) => scriptOf(char.codePointAt(0)!)).find((c) => !isShared(c));
    const scripts = scriptsOf(first);
    // The danda belongs to the scripts of India only, and never to the Latin text before it.
    if (own) script = own;
    else if (!isShared(scripts[0]!) && !scripts.includes(script)) script = scripts[0]!;
    const last = found.at(-1);
    // Line breaks and direction marks draw nothing, so they go with whatever stands before them.
    if (last && [...part].every((char) => isInvisible(char.codePointAt(0)!))) {
      last.end = end;
      continue;
    }
    const font = choose(part);
    if (last && last.script === script && last.font === font) last.end = end;
    else found.push({ start, end, script, font });
  }
  return found;
}

const isShared = (script: string) => script === 'Zyyy' || script === 'Zinh' || script === 'Zzzz';

/**
 * The width of a text on one line, in units of the font size. Each syllable takes the first font
 * that has all its characters. Undefined when none has them.
 */
export function textWidth(text: string, fonts: Font[], language: string): number | undefined {
  const found = pieces(text, (syllable) =>
    fonts.find((font) => Array.from(syllable).every((char) => font.has(char.codePointAt(0)!))),
  );
  let width = 0;
  for (const { font, script, start, end } of found) {
    if (!font) return undefined;
    for (const { advance } of font.shape(text, { script, language, start, end })) width += advance;
  }
  return width;
}

const BROKEN_VOWEL = new RegExp(Object.keys(BROKEN_VOWELS).join('|'), 'gu');

/**
 * Vowels typed as a letter and a sign that look like another letter, such as अो for ओ. Browsers
 * draw a dotted circle between the two. The small HarfBuzz that shapes text here does not.
 */
export const brokenVowels = (text: string) =>
  Array.from(text.matchAll(BROKEN_VOWEL), ({ 0: typed, index }) => {
    return { start: index, typed, right: BROKEN_VOWELS[typed]! };
  });

/** Marks and vowel signs that have no letter to sit on, whatever the font. */
export function looseMarks(text: string): number[] {
  const DEPENDENT = /^(Vowel_Dependent|Virama|Nukta|Bindu|Visarga|Pure_Killer|Gemination_Mark)$/;
  return graphemes(text)
    .filter(({ text: part }) => {
      const chars = [...part].map((char) => syllabicCategoryOf(char.codePointAt(0)!) ?? '');
      const hasLetter = /[\p{L}\p{N}\u25CC\u00A0-]/u.test(part);
      return !hasLetter && chars.some((category) => DEPENDENT.test(category));
    })
    .map(({ start }) => start);
}
