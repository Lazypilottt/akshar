/**
 * Finds the font file behind each letter on a screen, and lays the text out again with it. That
 * tells how far the letters really reach and which of them the reader cannot see.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Capture, CapturedText, Engine, FontFace, Run, Screen } from '@akshar/capture/schema';
import { graphemes, isLetterScript, isPictographic, scriptOf } from '@akshar/script';
import { isInvisible, pieces, type Font, type Glyph, type Piece } from '@akshar/script/shape';
import { readFont } from '@akshar/script/read-font';

/** A font as the browser found it: a file from the page or one of the system. */
export interface UsedFont {
  font: Font;
  /** The family name in the style sheet, or that of the system font. */
  family: string;
  source: 'web' | 'system';
}

export type TextPiece = Piece<UsedFont>;

interface Choice {
  used: UsedFont;
  covers: (codePoint: number) => boolean;
}

/** Splits a font-family list into names, without quotes. */
export const familiesOf = (list: string): string[] =>
  Array.from(list.matchAll(/"([^"]*)"|'([^']*)'|([^\s,][^,]*)/g), ([, double, single, plain]) =>
    (double ?? single ?? plain ?? '').trim(),
  ).filter(Boolean);

const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|math|system-ui|ui-.+|emoji)$/i;
/** Whether a family name stands for a font that the system chooses. */
export const isGeneric = (family: string) => GENERIC.test(family);

const weightsOf = (descriptor: string): [number, number] => {
  const [from = 400, to = from] = descriptor
    .split(/\s+/)
    .map((word) => ({ normal: 400, bold: 700 })[word] ?? (Number(word) || 400));
  return [from, to];
};

/** The faces of a family that fit a weight and style best, by the rules of CSS Fonts 4, 5.2. */
export function matchFaces(faces: FontFace[], weight: number, style: string): FontFace[] {
  const slanted = (value: string) => /italic|oblique/.test(value);
  const sameStyle = faces.filter((face) => slanted(face.style) === slanted(style));
  const candidates = sameStyle.length > 0 ? sameStyle : faces;
  const distance = ({ weight: descriptor }: FontFace) => {
    const [from, to] = weightsOf(descriptor);
    if (weight >= from && weight <= to) return 0;
    const lighter = to < weight;
    const gap = lighter ? weight - to : from - weight;
    // From 400 to 500, a weight up to 500 comes first, then lighter ones, then heavier ones.
    if (weight >= 400 && weight <= 500) {
      if (!lighter && from <= 500) return gap;
      return (lighter ? 1000 : 2000) + gap;
    }
    // Light text prefers lighter fonts, and bold text prefers bolder ones.
    return (lighter === weight < 400 ? 0 : 1000) + gap;
  };
  const best = Math.min(...candidates.map(distance));
  const [first] = candidates.filter((face) => distance(face) === best);
  return candidates.filter((face) => face.weight === first?.weight && face.style === first.style);
}

/** Reads the ranges of a unicode-range descriptor. */
function rangeTest(descriptor: string): (codePoint: number) => boolean {
  const ranges = descriptor.split(',').map((part) => {
    const [from = '0', to = from] = part.trim().replace(/^U\+/i, '').split('-');
    return [from.replaceAll('?', '0'), to.replaceAll('?', 'F')].map((hex) => parseInt(hex, 16));
  });
  return (codePoint) => ranges.some(([from, to]) => codePoint >= from! && codePoint <= to!);
}

type SystemFonts = Pick<Run, 'systemFonts' | 'systemCharacters'>;
/** What decides how a text is drawn, besides its fonts. */
export type DrawnBy = Pick<Screen, 'engine' | 'fonts'>;

/** The fonts of a run. Each file is read once. */
export class FontShelf {
  readonly #folder: string;
  readonly #systemFonts: Run['systemFonts'];
  /** Whether the system fonts of a profile have a character. */
  readonly #profiles: Map<string, (codePoint: number) => boolean>;
  readonly #files = new Map<string, Promise<Font | undefined>>();
  readonly #fonts = new Map<string, Font | undefined>();
  readonly #onNote: (note: string) => void;

  constructor(
    folder: string,
    { systemFonts, systemCharacters }: SystemFonts,
    onNote: (note: string) => void = () => undefined,
  ) {
    this.#folder = folder;
    this.#systemFonts = systemFonts;
    this.#profiles = new Map(
      Object.entries(systemCharacters).map(([name, ranges]) => [name, rangeTest(ranges)]),
    );
    this.#onNote = onNote;
  }

  async #read(file: string, weight?: number) {
    const key = `${file} ${weight ?? ''}`;
    const reading =
      this.#files.get(key) ??
      readFile(join(this.#folder, file))
        .then((data) => readFont(data, weight))
        .catch((error: unknown) => {
          this.#onNote(`The font ${file} could not be read: ${String(error)}`);
          return undefined;
        });
    this.#files.set(key, reading);
    this.#fonts.set(key, await reading);
  }

  /** Reads every font that a screen needs, so that `typeset` can work without waiting. */
  async prepare(capture: Capture): Promise<void> {
    const needed = new Set<string>();
    for (const { fonts } of capture.texts) {
      for (const { postScriptName, source } of fonts) {
        const file = source === 'system' && this.#systemFonts[postScriptName];
        if (file) needed.add(file);
      }
    }
    const weights = new Set(capture.texts.map((text) => Number(text.style.fontWeight)));
    await Promise.all([
      ...Array.from(needed, (file) => this.#read(file)),
      ...capture.fontFaces
        .filter((face) => face.file)
        .flatMap((face) => {
          const variable = /\s/.test(face.weight.trim());
          return variable
            ? Array.from(weights, (weight) => this.#read(face.file!, weight))
            : [this.#read(face.file!)];
        }),
    ]);
  }

  /** The fonts that a text may use, first choice first. */
  #stack(text: CapturedText, faces: FontFace[]): Choice[] {
    const weight = Number(text.style.fontWeight);
    const system = text.fonts.flatMap(({ family, postScriptName, source }): Choice[] => {
      const file = source === 'system' && this.#systemFonts[postScriptName];
      const font = file ? this.#fonts.get(`${file} `) : undefined;
      return font ? [{ used: { font, family, source }, covers: () => true }] : [];
    });
    const listed = familiesOf(text.style.fontFamily).flatMap((name): Choice[] => {
      const sameName = faces.filter((face) => face.family.toLowerCase() === name.toLowerCase());
      if (sameName.length > 0) {
        return matchFaces(sameName, weight, text.style.fontStyle)
          .toReversed() // Of two faces with the same character, the last one wins.
          .flatMap((face): Choice[] => {
            const key = `${face.file} ${/\s/.test(face.weight.trim()) ? weight : ''}`;
            const font = face.file && this.#fonts.get(key);
            if (!font) return [];
            const used: UsedFont = { font, family: face.family, source: 'web' };
            return [{ used, covers: rangeTest(face.unicodeRange) }];
          });
      }
      if (isGeneric(name)) return system;
      return system.filter(({ used }) => used.family.toLowerCase() === name.toLowerCase());
    });
    return [...listed, ...system];
  }

  typeset(text: CapturedText, capture: Capture, { engine, fonts }: DrawnBy): Typeset {
    const stack = this.#stack(text, capture.fontFaces);
    const fontFor = (syllable: string) => {
      const codePoints = Array.from(syllable, (char) => char.codePointAt(0)!);
      return stack.find(({ used, covers }) =>
        codePoints.every((char) => used.font.has(char) && (covers(char) || isInvisible(char))),
      )?.used;
    };
    const found = pieces(text.text, fontFor);
    // Chromium names the fonts of the system, and on Linux they can be read. The other browsers do
    // not, but there the profile decides which characters the system has. Without either nobody can
    // say that a character is missing.
    const inProfile = engine === 'chromium' ? undefined : this.#profiles.get(fonts);
    const known =
      inProfile !== undefined ||
      (text.fonts.length > 0 &&
        text.fonts.every(({ source, postScriptName }) => {
          return source === 'web' || postScriptName in this.#systemFonts;
        }));
    const has = (char: string) => {
      const codePoint = char.codePointAt(0)!;
      if (stack.some(({ used, covers }) => used.font.has(codePoint) && covers(codePoint))) {
        return true;
      }
      // Firefox brings its own font for emoji.
      return inProfile?.(codePoint) || (engine === 'firefox' && isPictographic(codePoint));
    };
    const missing = found
      .filter((piece) => !piece.font && known)
      .flatMap(({ start, end }) => [...text.text.slice(start, end)])
      .filter((char) => !isInvisible(char.codePointAt(0)!) && !/\s/.test(char) && !has(char));

    const webFamily = familiesOf(text.style.fontFamily).find((name) =>
      capture.fontFaces.some((face) => face.family.toLowerCase() === name.toLowerCase()),
    );
    const faces = capture.fontFaces.filter(
      (face) => face.family.toLowerCase() === webFamily?.toLowerCase(),
    );
    const weight = Number(text.style.fontWeight);
    const absent = matchFaces(faces, weight, text.style.fontStyle)
      .filter((face) => !face.file)
      .map((face) => rangeTest(face.unicodeRange));
    const isWaiting = (codePoint: number) => absent.some((covers) => covers(codePoint));
    const first = stack[0]?.used;
    const facts = { missing, fontFor, first, webFamily, isWaiting, engine };
    return new Typeset(text, found, facts);
  }
}

/** A glyph with its place in a line, in pixels on the page. y points down. */
export interface PlacedGlyph extends Glyph {
  font: Font;
  /** The painted area. Undefined for spaces. */
  area: { left: number; right: number; top: number; bottom: number } | undefined;
}

interface FontFacts {
  /** The browser that drew the text. */
  engine: Engine;
  /** The characters that no font has, so that the reader sees boxes. Empty when nobody knows. */
  missing: string[];
  /** The font that a browser takes for a syllable. */
  fontFor: (syllable: string) => UsedFont | undefined;
  /** The first font of the list. It draws the boxes for characters that no font has. */
  first: UsedFont | undefined;
  /** The first family of the font list that comes from the page. */
  webFamily: string | undefined;
  /** Whether the page has a font file for a character that the browser did not get. */
  isWaiting: (codePoint: number) => boolean;
}

/** A text as its fonts lay it out. */
export class Typeset implements FontFacts {
  readonly text: CapturedText;
  readonly pieces: TextPiece[];
  readonly engine: Engine;
  readonly missing: string[];
  readonly fontFor: FontFacts['fontFor'];
  readonly first: UsedFont | undefined;
  readonly webFamily: string | undefined;
  readonly isWaiting: (codePoint: number) => boolean;
  #lines: PlacedGlyph[][] | undefined;

  constructor(text: CapturedText, found: TextPiece[], facts: FontFacts) {
    this.text = text;
    this.pieces = found;
    this.engine = facts.engine;
    this.missing = facts.missing;
    this.fontFor = facts.fontFor;
    this.first = facts.first;
    this.webFamily = facts.webFamily;
    this.isWaiting = facts.isWaiting;
  }

  /** The missing characters that are letters of a script, and not signs or emoji. */
  get missingLetters(): string[] {
    return this.missing.filter((char) => isLetterScript(scriptOf(char.codePointAt(0)!)));
  }

  /**
   * Whether every font is known. It is not when no font has a character, or when the browser did
   * not say which system font it used.
   */
  get complete(): boolean {
    return this.pieces.every((piece) => piece.font);
  }

  /**
   * How much of a shortened text the reader sees. The probe says how many characters have room, but
   * browsers do not cut between characters:
   *
   * - Chromium hides a glyph that has not enough room, and a glyph can stand for several characters.
   * - Firefox hides whole grapheme clusters, and paints half a glyph that belongs to two of them.
   * - WebKit names the first character of the last glyph that it shows.
   */
  get visibleEnd(): number | undefined {
    const { text, lang, visibleEnd } = this.text;
    if (visibleEnd === undefined) return undefined;
    if (this.engine === 'firefox') {
      const cut = graphemes(text).find(({ start, end }) => start < visibleEnd && visibleEnd < end);
      return cut?.start ?? visibleEnd;
    }
    const piece = this.pieces.find((item) => item.start < visibleEnd && visibleEnd < item.end);
    if (!piece?.font) return visibleEnd;
    const options = { script: piece.script, language: lang, start: piece.start, end: piece.end };
    const glyphs = piece.font.font.shape(text, options);
    const starts = glyphs.map((glyph) => glyph.start);
    if (this.engine === 'webkit') {
      return Math.min(piece.end, ...starts.filter((start) => start >= visibleEnd));
    }
    return Math.max(piece.start, ...starts.filter((start) => start <= visibleEnd));
  }

  /** The glyphs of every line, each line from left to right. */
  get lines(): PlacedGlyph[][] {
    return (this.#lines ??= this.text.lines.map((line) => this.#placeLine(line)));
  }

  #placeLine({ start, end, box }: CapturedText['lines'][number]): PlacedGlyph[] {
    const { text, lang, dir, ascent } = this.text;
    const visibleEnd = this.visibleEnd ?? Infinity;
    const { fontSize } = this.text.style;
    const runs = this.pieces.flatMap((piece) => {
      const from = Math.max(piece.start, start);
      const to = Math.min(piece.end, end, visibleEnd);
      if (from >= to || !piece.font) return [];
      const { font } = piece.font;
      const options = { script: piece.script, language: lang, start: from, end: to };
      return [{ font, glyphs: font.shape(text, options) }];
    });
    if (dir === 'rtl') runs.reverse();
    const advance = runs.flatMap(({ glyphs }) => glyphs).reduce((sum, g) => sum + g.advance, 0);
    // Letter spacing and justified lines are wider than the letters. All parts share the rest.
    const stretch = advance > 0 && visibleEnd >= end ? box.width / (advance * fontSize) : 1;
    let offset = 0;
    return runs.flatMap(({ font, glyphs }) => {
      const from = offset;
      offset += glyphs.reduce((sum, glyph) => sum + glyph.advance, 0);
      return glyphs.map((glyph) => {
        const ink = font.ink(glyph.id);
        const x = box.x + (from + glyph.x) * fontSize * stretch;
        const y = box.y + ascent - glyph.y * fontSize;
        const area = ink && {
          left: x + ink.left * fontSize,
          right: x + ink.right * fontSize,
          top: y - ink.top * fontSize,
          bottom: y - ink.bottom * fontSize,
        };
        return { ...glyph, font, area };
      });
    });
  }

  /** How far the letters of each line reach above and below its baseline, in pixels. */
  reach(): { above: number; below: number }[] {
    return this.lines.map((glyphs, index) => {
      const baseline = this.text.lines[index]!.box.y + this.text.ascent;
      const areas = glyphs.flatMap(({ area }) => area ?? []);
      return {
        above: Math.max(0, ...areas.map(({ top }) => baseline - top)),
        below: Math.max(0, ...areas.map(({ bottom }) => bottom - baseline)),
      };
    });
  }

  /**
   * Whether letters of one line touch those of the next. Only letters right above each other
   * count: a deep letter over a gap is no problem.
   */
  linesTouch(): boolean {
    return this.lines.some((upper, index) =>
      this.lines[index + 1]?.some(({ area: low }) =>
        upper.some(
          ({ area: up }) =>
            up && low && up.left < low.right && up.right > low.left && up.bottom > low.top + 0.5,
        ),
      ),
    );
  }
}
