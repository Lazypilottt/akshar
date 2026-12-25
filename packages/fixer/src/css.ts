/**
 * Rules for the style sheet that take the cause of a finding away. They follow from what was
 * measured and need no model. Each names only the properties that have to change.
 */
import type { Capture, CapturedText, CssFix, CssRule, Finding } from '@akshar/capture/schema';
import {
  familiesOf,
  isGeneric,
  shortSelector,
  tooNarrow,
  type DrawnBy,
  type MessageId,
  type ReasonId,
  type Typeset,
} from '@akshar/checkers';
import { getLanguage, LANGUAGES } from 'akshar-script';

/** One place where a finding shows. */
export interface Place {
  text: CapturedText;
  capture: Capture;
  screen: DrawnBy;
  message: Finding['message'];
}

type Rule = {
  selector: string;
  css: Record<string, string>;
  reason: { id: ReasonId; params: Record<string, string | number> };
};
type Limit = NonNullable<CapturedText['clipY']> | NonNullable<CapturedText['panel']>;
type TypesetOf = (text: CapturedText, capture: Capture, screen: DrawnBy) => Typeset;

const px = (value: number) => `${value}px`;
const defined = <T>(items: (T | undefined)[]) => items.filter((item) => item !== undefined);

/**
 * How a style sheet names a place: from its last stable name on. A style sheet does not reach into
 * a web component, so there the rule belongs to the component itself.
 */
const selectorFor = (selector: string) => shortSelector(selector.split(' >>> ').at(-1)!);

/** The given sizes of a limit at all places, for example 86 and 120 px. */
const given = (limits: (Limit | undefined)[], name: keyof NonNullable<Limit['fixed']>) =>
  defined(limits.map((limit) => limit?.fixed?.[name]));

/** Lets a box grow in height. */
function taller(limits: (Limit | undefined)[]): Rule[] {
  const limit = limits.find((item) => item?.fixed?.height ?? item?.fixed?.maxHeight);
  if (!limit) return [];
  const selector = selectorFor(limit.selector);
  const heights = given(limits, 'height');
  const highest = given(limits, 'maxHeight');
  const rules: Rule[] = [];
  if (heights.length > 0) {
    const height = Math.round(Math.min(...heights));
    rules.push({
      selector,
      css: { height: 'auto', 'min-height': px(height) },
      reason: { id: 'css.height', params: { height } },
    });
  }
  if (highest.length > 0) {
    const height = Math.round(Math.min(...highest));
    rules.push({
      selector,
      css: { 'max-height': 'none' },
      reason: { id: 'css.max-height', params: { height } },
    });
  }
  return rules;
}

/** Lets a box grow in width, and the text wrap when that is not enough. */
function wider(places: Place[]): Rule[] {
  const limits = places.map(({ text }) => tooNarrow(text));
  const limit = limits.find((item) => item?.fixed?.width ?? item?.fixed?.maxWidth);
  const widths = given(limits, 'width');
  const widest = given(limits, 'maxWidth');
  const rules: Rule[] = [];
  if (limit && widths.length > 0) {
    const width = Math.round(Math.min(...widths));
    rules.push({
      selector: selectorFor(limit.selector),
      css: { width: 'fit-content', 'min-width': px(width), 'max-width': '100%' },
      reason: { id: 'css.width', params: { width } },
    });
  } else if (limit && widest.length > 0) {
    const width = Math.round(Math.min(...widest));
    rules.push({
      selector: selectorFor(limit.selector),
      css: { 'max-width': '100%' },
      reason: { id: 'css.max-width', params: { width } },
    });
  }
  const single = places.find(({ text }) => /^(nowrap|pre)$/.test(text.style.whiteSpace));
  if (single) {
    const { reason } = rules[0] ?? { reason: { id: 'css.wrap', params: {} } as const };
    const selector = selectorFor(single.text.selector);
    rules.push({ selector, css: { 'white-space': 'normal' }, reason });
    // More lines need more height.
    rules.push(...taller(limits));
  }
  return rules;
}

/** Limits a rule to one language when the page says which language a text has. */
function onlyFor({ text }: Place, language: string) {
  const known = getLanguage(text.lang)?.code === language;
  return known ? { suffix: `:lang(${language})`, only: { only: language } } : { suffix: '' };
}

function lineHeight(places: Place[], language: string): Rule {
  const minimum = Math.max(...places.map(({ message }) => Number(message.params['minimum'])));
  const { suffix, only } = onlyFor(places[0]!, language);
  return {
    selector: selectorFor(places[0]!.text.selector) + suffix,
    css: { 'line-height': String(minimum) },
    reason: { id: 'css.line-height', params: { language, minimum, ...only } },
  };
}

/** The web font that the page uses for a script in its other texts, if it has all the letters. */
function fontOfPage({ text, capture, screen }: Place, script: string, typesetOf: TypesetOf) {
  const own = familiesOf(text.style.fontFamily).map((name) => name.toLowerCase());
  const letters = Array.from(text.text)
    .filter((char) => /\p{L}/u.test(char))
    .map((char) => char.codePointAt(0)!);
  const counts = new Map<string, number>();
  for (const other of capture.texts) {
    for (const { font: used, script: written } of typesetOf(other, capture, screen).pieces) {
      if (!used || used.source !== 'web' || written !== script) continue;
      if (own.includes(used.family.toLowerCase()) || !used.font.joins(script)) continue;
      if (!letters.every((letter) => used.font.has(letter))) continue;
      counts.set(used.family, (counts.get(used.family) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Adds a font for the script. A font that lost its rules has to come after it. */
function fontStack(place: Place, language: string, typesetOf: TypesetOf, broken?: string): Rule[] {
  const script = String(place.message.params['script']);
  const known = fontOfPage(place, script, typesetOf);
  const font = known ?? LANGUAGES.find((item) => item.script === script)?.font;
  if (!font) return [];
  const names = familiesOf(place.text.style.fontFamily);
  const at = broken
    ? names.findIndex((name) => name.toLowerCase() === broken.toLowerCase())
    : names.findLastIndex((name) => !isGeneric(name)) + 1 || names.length;
  // Naming a font twice changes nothing. Then it is the text that has unusual characters.
  if (at < 0 || (!broken && names.includes(font))) return [];
  const list = names.toSpliced(at, 0, font);
  const css = { 'font-family': list.map((n) => (isGeneric(n) ? n : `"${n}"`)).join(', ') };
  // Each language needs another font, and the rule replaces the whole list.
  const selector = selectorFor(place.text.selector) + onlyFor(place, language).suffix;
  const family = broken ?? names[0]!;
  const id = broken ? 'css.font-first' : 'css.font';
  return [
    { selector, css, reason: { id, params: { family, font, script } } },
    { selector, css, reason: { id: known ? 'css.font-page' : 'css.font-load', params: { font } } },
  ];
}

function rulesFor(finding: Finding, places: Place[], typesetOf: TypesetOf): Rule[] {
  const [first] = places as [Place];
  const { language } = finding;
  const { id, params } = finding.message;
  switch (id as MessageId) {
    case 'overflow.cut':
    case 'overflow.ellipsis':
    case 'overflow.spill':
    case 'overflow.page':
    case 'length-risk.width':
    case 'length-risk.page':
    case 'cut-syllable.browser':
      return wider(places);
    case 'overflow.clamped':
    case 'length-risk.lines': {
      const lines = Math.max(...places.map(({ message }) => Number(message.params['lines'])));
      const place = tooNarrow(first.text);
      if (!place) return [];
      const reason = { id: 'css.lines', params: { lines, visible: params['visible']! } } as const;
      const css = { '-webkit-line-clamp': String(lines) };
      return [{ selector: selectorFor(place.selector), css, reason }];
    }
    case 'clipping.line-height':
      return [
        lineHeight(places, language),
        ...taller(places.map(({ text }) => text.clipY ?? text.panel)),
      ];
    case 'clipping.touching':
      return [lineHeight(places, language)];
    case 'clipping.height':
    case 'clipping.lines':
    case 'clipping.spill': {
      const limits = places.map(({ text }) => text.clipY ?? text.panel);
      const rules = taller(limits);
      // A box that hides a whole line can hide that the lines are too close as well.
      const [now, least, fontSize] = ['lineHeight', 'minimum', 'fontSize'].map((name) =>
        Number(params[name]),
      ) as [number, number, number];
      const step = 0.1; // The advised line height is rounded up to it.
      if (rules.length > 0 && now < (least - step) * fontSize) {
        return [lineHeight(places, language), ...rules];
      }
      // Firefox does not say that a height is given, but nothing else cuts a single box off.
      if (rules.length > 0 || !limits[0] || first.screen.engine !== 'firefox') return rules;
      const css = { height: 'auto', 'min-height': px(Number(params['room'] ?? 0)) };
      const selector = selectorFor(limits[0].selector);
      return [{ selector, css, reason: { id: 'css.height', params: {} } }];
    }
    case 'missing-glyphs.boxes':
    case 'missing-glyphs.fallback':
      return fontStack(first, language, typesetOf);
    case 'shaping.font-rules':
      return fontStack(first, language, typesetOf, String(params['family']));
    case 'broken-syllable.break-all':
      return [
        {
          selector: selectorFor(first.text.selector),
          css: { 'word-break': 'normal', 'overflow-wrap': 'break-word' },
          reason: { id: 'css.break', params: {} },
        },
      ];
    case 'broken-syllable.narrow': {
      const frame = first.text.frame;
      if (!frame) return [];
      const reason = { id: 'css.word', params: {} } as const;
      return [
        // With "anywhere" the smallest width would count single letters instead of words.
        {
          selector: selectorFor(first.text.selector),
          css: { 'overflow-wrap': 'break-word' },
          reason,
        },
        { selector: selectorFor(frame.selector), css: { 'min-width': 'min-content' }, reason },
      ];
    }
    default:
      return [];
  }
}

/** The rules for one finding, or undefined when a style sheet cannot help. */
export function cssFix(
  finding: Finding,
  places: Place[],
  typesetOf: TypesetOf,
): CssFix | undefined {
  if (places.length === 0) return undefined;
  const found = rulesFor(finding, places, typesetOf);
  if (found.length === 0) return undefined;
  const bySelector = new Map<string, Record<string, string>>();
  for (const { selector, css } of found) {
    bySelector.set(selector, { ...bySelector.get(selector), ...css });
  }
  const rules = Array.from(bySelector, ([selector, css]): CssRule => {
    const declarations = Object.entries(css).map(([property, value]) => ({ property, value }));
    return { selector, declarations };
  });
  const reasons = new Map(found.map(({ reason }) => [reason.id, reason]));
  return { finding: finding.id, rules, reasons: [...reasons.values()] };
}
