/** Tells whether another text would fit in the place of one, laid out with the same fonts. */
import type { CapturedText, Size } from '@akshar/capture/schema';
import { tooNarrow, type FontShelf } from '@akshar/checkers';
import { graphemes } from '@akshar/script';
import type { Place } from './css';

/** The width of a text on one line, in pixels. Undefined when a font is not known. */
export function widthOf(words: string, place: Place, fonts: FontShelf): number | undefined {
  const { visibleEnd: _, ...rest } = place.text;
  const text: CapturedText = {
    ...rest,
    text: words,
    lines: [{ box: rest.box, start: 0, end: words.length }],
  };
  const layout = fonts.typeset(text, place.capture, place.screen);
  if (!layout.complete) return undefined;
  const { fontSize, letterSpacing } = text.style;
  const advance = layout.lines.flat().reduce((sum, glyph) => sum + glyph.advance, 0);
  const spacing = parseFloat(letterSpacing) || 0;
  return advance * fontSize + spacing * graphemes(words).length;
}

/** The room for one line, between where the text starts and where it would be cut off or leave. */
function roomFor({ text, message }: Place): number {
  const { box, dir, panel, frame } = text;
  const end = box.x + box.width;
  // The page scrolls sideways when a text goes past the edge of the screen.
  if (message.id === 'overflow.page') return Number(message.params['room']) - box.x;
  const rooms = [panel, frame]
    .map((item) => item?.inner.width)
    .filter((width) => width !== undefined && width < box.width);
  const limit = tooNarrow(text);
  if (limit && 'from' in limit) {
    const { from, to } = limit;
    rooms.push(dir === 'rtl' ? Math.min(end, to) - from : to - Math.max(box.x, from));
  }
  return Math.min(...(rooms as number[]));
}

/** What a text would need at one place. Undefined when that cannot be measured. */
export function sizeAt(words: string, place: Place, fonts: FontShelf): Size | undefined {
  const { text, message } = place;
  const width = (part: string) => widthOf(part, place, fonts);
  if (message.id === 'overflow.clamped') {
    const room = text.frame?.inner.width ?? tooNarrow(text)?.fixed?.width;
    if (!room) return undefined;
    const need = countLines(words, room, width);
    if (need === undefined) return undefined;
    return { need, room: Number(message.params['visible']), unit: 'lines' };
  }
  const room = roomFor(place);
  // A text that wraps already is too wide only because of its longest word.
  const parts = text.lines.length > 1 ? words.split(/\s+/) : [words];
  const widths = parts.map(width);
  if (!Number.isFinite(room) || widths.includes(undefined)) return undefined;
  return { need: Math.max(...(widths as number[])), room, unit: 'px' };
}

/** Fills lines with as many words as fit, as browsers do. */
function countLines(words: string, room: number, width: (part: string) => number | undefined) {
  let lines = 1;
  let line = '';
  for (const word of words.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    const need = width(longer);
    if (need === undefined) return undefined;
    if (line && need > room) {
      lines++;
      line = word;
    } else line = longer;
  }
  return lines;
}

export const fits = ({ need, room }: Size) => need <= room;
/** The size at the place where a text fits worst. */
export const tightest = (sizes: Size[]): Size =>
  sizes.reduce((worst, size) => (size.need / size.room > worst.need / worst.room ? size : worst));
