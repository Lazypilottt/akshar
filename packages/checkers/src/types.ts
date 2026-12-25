import type {
  Capture,
  CodePlace,
  CapturedText,
  FailureClass,
  Rect,
  Screen,
  Severity,
  Viewport,
} from '@akshar/capture/schema';
import type { Language } from '@akshar/script';
import type { CodeOnScreen } from './concatenated';
import type { MessageId } from './messages';
import type { Typeset } from './typeset';
import type { Wording } from './wording';

/** One screen in one language, with everything a checker may look at. */
export interface ScreenInput {
  screen: Screen;
  viewport: Viewport;
  language: Language;
  capture: Capture;
  /** Finds the same place on the screen in the source language. */
  sourceOf: (text: CapturedText) => CapturedText | undefined;
  allowWords: readonly string[];
  /** Lays a text out with the fonts that drew it. */
  typeset: (text: CapturedText) => Typeset;
  /** What the texts of this language say in full. */
  wording: Wording;
  /** What the source code tells about the texts of this language. */
  code?: CodeOnScreen | undefined;
}

/** One bug at one place on one screen. */
export interface Problem {
  class: FailureClass;
  severity: Severity;
  text: CapturedText;
  area: Rect;
  message: { id: MessageId; params: Record<string, string | number> };
  /** What is wrong, when that is not the text itself. All texts with the same cause are one finding. */
  place?: string;
  /** Where the source code or a translation file causes it. */
  code?: CodePlace;
}

export type Checker = (input: ScreenInput) => Problem[];

/** Leaves out values that are not known, so that the sentence about them is left out as well. */
export function params(
  values: Record<string, string | number | undefined>,
): Record<string, string | number> {
  const known = Object.entries(values).filter(([, value]) => value !== undefined);
  return Object.fromEntries(
    known.map(([name, value]) => [name, typeof value === 'number' ? tidy(value) : value!]),
  );
}
const tidy = (value: number) => (value < 10 ? Math.round(value * 10) / 10 : Math.round(value));

export const right = (box: Rect) => box.x + box.width;
export const bottom = (box: Rect) => box.y + box.height;

/** The end of a selector from its last stable name on, which is enough to recognise a place. */
export const shortSelector = (selector: string) =>
  /(?:\[[^\]]*\]|#[\w-]+)[^[\]#]*$/.exec(selector)?.[0] ?? selector;
