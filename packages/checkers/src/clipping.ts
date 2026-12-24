import type { CapturedText, Rect } from '@akshar/capture/schema';
import { INK, type Language } from '@akshar/script';
import { bottom, params, shortSelector, type Checker, type Problem } from './types';
import { scriptOfText } from './script';

const TOLERANCE = 1;
/** Reach of Latin letters, for texts without letters of an Indian script. */
const LATIN = { above: 0.76, below: 0.22 };
/** Numbers have no parts below the line except the comma. */
const NUMBERS = { above: 0.72, below: 0.14 };

interface Reach {
  above: number;
  below: number;
}

/** How far the letters of a text reach from the baseline, in pixels. */
function reachOf(text: CapturedText, language: Language): Reach {
  const script = scriptOfText(text.text);
  const { above, below } =
    script === language.script ? INK[script] : script === undefined ? NUMBERS : LATIN;
  return { above: above * text.style.fontSize, below: below * text.style.fontSize };
}

/** Lines that a reader can see, and how much is cut off above and below them. */
function measure(text: CapturedText, reach: Reach) {
  const { clipY, ascent, visibleEnd = Infinity } = text;
  const lines = text.lines.filter((line) => line.start < visibleEnd);
  let above = 0;
  let below = 0;
  let visible = 0;
  for (const { box } of lines) {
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
export const clipping: Checker = ({ capture, language, sourceOf }) => {
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    if (text.lines.length === 0) continue;
    const source = sourceOf(text);
    const reach = reachOf(text, language);
    const { fontSize, lineHeight } = text.style;
    const { above, below, lost, visible } = measure(text, reach);
    const place = shortSelector(text.clipY?.selector ?? text.panel?.selector ?? text.selector);
    const minimum = Math.ceil(((reach.above + reach.below) / fontSize) * 10) / 10;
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
      if (source && measure(source, LATIN).lost > 0) continue;
      const lines = text.lines.length;
      add('clipping.lines', 'critical', { lines, visible, englishLines: source?.lines.length });
      continue;
    }
    const top = above > TOLERANCE;
    if (top || below > TOLERANCE) {
      const cut = Math.max(above, below);
      const edge = top && below > TOLERANCE ? 'both' : top ? 'top' : 'bottom';
      // With enough space between the lines, the height of the box is what cuts the text.
      const id = lineHeight < reach.above + reach.below - TOLERANCE ? 'line-height' : 'height';
      const room = text.clipY!.to - text.clipY!.from;
      add(`clipping.${id}`, cut > fontSize * 0.12 ? 'serious' : 'minor', { cut, edge, room });
      continue;
    }
    const spill = text.panel ? bottom(text.box) - bottom(text.panel.box) : 0;
    if (!text.clipY && text.panel && spill > fontSize * 0.25) {
      const english = source?.box.height;
      add('clipping.spill', 'serious', {
        need: text.box.height,
        room: text.panel.box.height,
        english,
      });
      continue;
    }
    if (text.lines.length > 1 && lineHeight < reach.above + reach.below - TOLERANCE) {
      add('clipping.touching', 'minor', { need: reach.above + reach.below });
    }
  }
  return problems;
};

/** The part of the text box that is not cut off. */
function visibleArea({ box, clipY, clipX }: CapturedText): Rect {
  const x = Math.max(box.x, clipX?.from ?? -Infinity);
  const y = Math.max(box.y, clipY?.from ?? -Infinity);
  const width = Math.min(box.x + box.width, clipX?.to ?? Infinity) - x;
  return { x, y, width, height: Math.min(bottom(box), clipY?.to ?? Infinity) - y };
}
