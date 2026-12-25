import type { CapturedText } from '@akshar/capture/schema';
import { params, right, shortSelector, type Checker, type Problem } from './types';

/** Differences up to this many pixels come from rounding and side bearings. */
const TOLERANCE = 1;

const width = (edges: { from: number; to: number }) => edges.to - edges.from;

/** How many lines can be seen, when a text is limited to a number of lines. */
const shownLines = (text: CapturedText) =>
  text.lines.filter((line) => line.start < (text.visibleEnd ?? Infinity)).length;

/** How far a text runs past the visible area or its box, sideways. */
function cutBy({ box, clipX }: CapturedText) {
  return clipX ? Math.max(clipX.from - box.x, right(box) - clipX.to) : 0;
}

/** The box that a text runs over: one that can be seen, such as a button, or else its block. */
const spilledBox = ({ box, panel, frame }: CapturedText) =>
  [panel, frame].find(
    (item) => item && Math.max(item.box.x - box.x, right(box) - right(item.box)) > TOLERANCE,
  );

/** What keeps a text from getting wider: the area that cuts it off, or the box that it leaves. */
export const tooNarrow = (text: CapturedText) =>
  text.clipX && (text.visibleEnd !== undefined || cutBy(text) > TOLERANCE)
    ? text.clipX
    : spilledBox(text);

/** Class 1: text that is wider than the place it has. */
export const overflow: Checker = ({ capture, viewport, language, sourceOf, typeset }) => {
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    // The boxes of letters that no font has are not as wide as the letters.
    if (typeset(text).missingLetters.length > 0) continue;
    const source = sourceOf(text);
    const { box, clipX, panel } = text;
    const common = {
      role: text.role,
      text: text.text,
      language: language.code,
      need: box.width,
      english: source?.lines.length === 1 ? source.box.width : undefined,
    };
    const add = (
      id: `overflow.${'cut' | 'ellipsis' | 'clamped' | 'spill' | 'page'}`,
      severity: Problem['severity'],
      values: Record<string, string | number | undefined>,
      area = box,
    ) =>
      problems.push({
        class: 'overflow',
        severity,
        text,
        area,
        message: {
          id,
          params: params({ ...common, ...values, place: shortSelector(values['place'] as string) }),
        },
      });

    if (text.visibleEnd !== undefined && clipX) {
      // When English is shortened in the same place, the design allows it.
      const severity = source?.visibleEnd !== undefined ? 'minor' : 'serious';
      const visible = { ...box, x: Math.max(box.x, clipX.from) };
      visible.width = Math.min(right(box), clipX.to) - visible.x;
      const hidden = text.text.slice(text.visibleEnd).trim();
      if (text.lines.length > 1) {
        const lines = text.lines.length;
        const values = { lines, visible: shownLines(text), englishLines: source?.lines.length };
        add('overflow.clamped', severity, { ...values, hidden, place: clipX.selector }, visible);
      } else {
        add(
          'overflow.ellipsis',
          severity,
          { room: width(clipX), hidden, place: clipX.selector },
          visible,
        );
      }
      continue;
    }
    if (clipX && cutBy(text) > TOLERANCE) {
      const severity = source && cutBy(source) > TOLERANCE ? 'minor' : 'serious';
      const from = Math.max(box.x, clipX.from);
      const area = { ...box, x: from, width: Math.min(right(box), clipX.to) - from };
      add('overflow.cut', severity, { room: area.width, place: clipX.selector }, area);
      continue;
    }
    const spilled = spilledBox(text);
    if (spilled) {
      const sourceBox = spilled === panel ? source?.panel : source?.frame;
      const english = source && sourceBox && right(source.box) - right(sourceBox.box) > TOLERANCE;
      const severity = spilled === panel && !english ? 'serious' : 'minor';
      add('overflow.spill', severity, { room: spilled.inner.width, place: spilled.selector });
      continue;
    }
    if (capture.width > viewport.width + TOLERANCE && right(box) > viewport.width + TOLERANCE) {
      const over = right(box) - viewport.width;
      const place = text.frame?.selector ?? text.selector;
      add('overflow.page', 'serious', { over, room: viewport.width, place });
    }
  }
  return problems;
};
