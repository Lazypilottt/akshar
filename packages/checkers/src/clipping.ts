import type { CapturedText, Rect } from '@akshar/capture/schema';
import { INK, type Language } from '@akshar/script';
import { bottom, params, shortSelector, type Checker, type Problem } from './types';
import { scriptOfText } from './script';

const TOLERANCE = 1;
/** From here on a mark loses so much, in font sizes, that it may be read as another one. */
const MARK_LOST = 0.08;
/** Reach of Latin letters, for texts without letters of an Indian script. */
const LATIN = { above: 0.76, below: 0.22 };
/** Numbers have no parts below the line except the comma. */
const NUMBERS = { above: 0.72, below: 0.14 };

interface Reach {
  above: number;
  below: number;
}

/** Rounded up, as people write line heights. */
const asLineHeight = (value: number) => Math.ceil(value * 10 - 0.01) / 10;

const inPixels = ({ above, below }: Reach, fontSize: number): Reach => ({
  above: above * fontSize,
  below: below * fontSize,
});

/** How far letters usually reach from the baseline, for text whose font is not known. */
function usualReach({ text, style }: CapturedText, language: Language): Reach {
  const script = scriptOfText(text);
  const usual = script === language.script ? INK[script] : script === undefined ? NUMBERS : LATIN;
  return inPixels(usual, style.fontSize);
}

/** Lines that a reader can see, and how much is cut off above and below them. */
function measure(text: CapturedText, reachOfLine: (line: number) => Reach) {
  const { clipY, ascent, visibleEnd = Infinity } = text;
  const lines = text.lines.filter((line) => line.start < visibleEnd);
  let above = 0;
  let below = 0;
  let visible = 0;
  for (const [index, { box }] of lines.entries()) {
    const reach = reachOfLine(index);
    const baseline = box.y + ascent;
    // A line counts as lost when not even the lower half of its letters is visible.
    if (clipY && (clipY.to < baseline - reach.above / 2 || clipY.from > baseline)) continue;
    visible++;
    if (!clipY) continue;
    above = Math.max(above, clipY.from - (baseline - reach.above));
    below = Math.max(below, baseline + reach.below - clipY.to);
  }
  return { above, below, lost: lines.length - visible, visible };
}

/** Class 2: letters, marks or whole lines that are cut off at the top or bottom. */
export const clipping: Checker = ({ capture, language, sourceOf, typeset }) => {
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    if (text.lines.length === 0) continue;
    const source = sourceOf(text);
    const { fontSize, lineHeight } = text.style;
    const layout = typeset(text);
    const usual = usualReach(text, language);
    const lines = layout.complete ? layout.reach() : text.lines.map(() => usual);
    const { above, below, lost, visible } = measure(text, (line) => lines[line]!);
    // Room for these letters, and for the usual ones, because the text may change.
    const reach = {
      above: Math.max(usual.above, ...lines.map((line) => line.above)),
      below: Math.max(usual.below, ...lines.map((line) => line.below)),
    };
    const place = shortSelector(text.clipY?.selector ?? text.panel?.selector ?? text.selector);
    // Extra line height is shared evenly above and below the letters of the font, wherever the
    // marks need it (CSS Inline Layout 3, 4.2). So the side with the least room decides.
    const { ascent, descent } = text;
    const missing = Math.max(reach.above - ascent, reach.below - descent);
    const enough = ascent + descent + 2 * missing;
    const minimum = asLineHeight(enough / fontSize);
    const add = (
      id: `clipping.${'lines' | 'line-height' | 'height' | 'spill' | 'touching'}`,
      severity: Problem['severity'],
      values: Record<string, string | number | undefined>,
      area: Rect = visibleArea(text),
    ) =>
      problems.push({
        class: 'clipping',
        severity,
        text,
        area,
        message: {
          id,
          params: params({
            ...{ role: text.role, text: text.text, language: language.code, place, minimum },
            ...{ fontSize, lineHeight, ...values },
          }),
        },
      });

    if (lost > 0) {
      // Boxes that hide lines on purpose, such as "read more", hide them in English as well.
      const latin = source && inPixels(LATIN, source.style.fontSize);
      if (source && measure(source, () => latin!).lost > 0) continue;
      const englishLines = source?.lines.length;
      add('clipping.lines', 'critical', { lines: text.lines.length, visible, englishLines });
      continue;
    }
    const top = above > TOLERANCE;
    if (top || below > TOLERANCE) {
      const cut = Math.max(above, below);
      const edge = top && below > TOLERANCE ? 'both' : top ? 'top' : 'bottom';
      // With enough space between the lines, the height of the box is what cuts the text.
      const id = lineHeight < enough - TOLERANCE ? 'line-height' : 'height';
      const room = text.clipY!.to - text.clipY!.from;
      add(`clipping.${id}`, cut > fontSize * MARK_LOST ? 'serious' : 'minor', { cut, edge, room });
      continue;
    }
    if (!text.clipY && text.panel && spillOf(text) > fontSize * 0.25) {
      const english = source?.box.height;
      // When English does the same, the box is too low for every language.
      const same = source && spillOf(source) > source.style.fontSize * 0.25;
      add('clipping.spill', same ? 'minor' : 'serious', {
        need: text.box.height,
        room: text.panel.box.height,
        english,
      });
      continue;
    }
    const tight = lineHeight < reach.above + reach.below - TOLERANCE;
    if (text.lines.length > 1 && (layout.complete ? layout.linesTouch() : tight)) {
      const need = reach.above + reach.below;
      add('clipping.touching', 'minor', { need, minimum: asLineHeight(need / fontSize) });
    }
  }
  return problems;
};

/** How far a text runs over the bottom of the box that it stands in. */
const spillOf = ({ box, panel }: CapturedText) => (panel ? bottom(box) - bottom(panel.box) : 0);

/** The part of the text box that is not cut off. */
function visibleArea({ box, clipY, clipX }: CapturedText): Rect {
  const x = Math.max(box.x, clipX?.from ?? -Infinity);
  const y = Math.max(box.y, clipY?.from ?? -Infinity);
  const width = Math.min(box.x + box.width, clipX?.to ?? Infinity) - x;
  return { x, y, width, height: Math.min(bottom(box), clipY?.to ?? Infinity) - y };
}
