/**
 * Turns the trace that HarfBuzz writes while it lays out a syllable into a few steps that a person
 * can follow. HarfBuzz reports each rule that it tries. Rules that change nothing that can be seen
 * are left out, and changes by the same rule are one step.
 */

/** What HarfBuzz says at one moment, as `shapeWithTrace` returns it. */
export interface TraceEntry {
  /** The message, such as "ligated glyph at 0". */
  m: string;
  /** The buffer after it: characters (u) at first, then glyphs (g). */
  t: { u?: number; g?: number }[];
}

export type StepKind =
  /** The characters as the text stores them. */
  | 'characters'
  /** A character that stands for two parts is split, such as ொ in Tamil. */
  | 'split'
  /** Characters become one, such as a letter and its nukta. */
  | 'combine'
  /** The characters are treated as one syllable. */
  | 'syllable'
  /** A mark without a letter gets a dotted circle. */
  | 'circle'
  /** Parts change places. */
  | 'reorder'
  /** A rule of the font puts other shapes in. */
  | 'substitute'
  /** Every shape gets its place. This is what the reader sees. */
  | 'place';

export interface StepGlyph {
  /** The same from step to step as long as the shape stays the same. */
  key: number;
  /**
   * Index of the glyph in the font. 0 is the box for a missing character. Below 0 it is a character
   * drawn on its own, with its code point: Nastaliq fonts have no shape for a letter before their
   * rules have run.
   */
  id: number;
  /** The keys of the shapes in the step before that it was made of. Empty when it is unchanged. */
  from: number[];
  /** The characters that it stands for, as indexes. Empty for a dotted circle. */
  of: number[];
  /** The place of its origin in the last step, in units of the font size. y points up. */
  x?: number;
  y?: number;
}

export interface Step {
  kind: StepKind;
  /** The OpenType features that made the change, such as "rphf". */
  rules?: string[];
  /** In the order of reading, but from left to right in the last step. */
  glyphs: StepGlyph[];
}

interface Item {
  id: number;
  of: number[];
  /** The keys of the last step that it comes from. */
  links: number[];
}

interface Shapes {
  /** The glyph of a character on its own, or 0. */
  glyph: (codePoint: number) => number;
  /** Something that is equal for glyphs that look the same, and empty for those without ink. */
  look: (glyph: number) => string;
  isCircle: (glyph: number) => boolean;
  isInvisible: (codePoint: number) => boolean;
}

/** The rules that give a letter its form for the start, middle or end of a word work together. */
const FORMS = new Set(['ccmp', 'isol', 'fina', 'fin2', 'fin3', 'medi', 'med2', 'init']);

const numbers = (list: string) => list.split(',').map(Number);
const union = (lists: number[][]) => [...new Set(lists.flat())].sort((a, b) => a - b);
const merge = (id: number, parts: Item[]): Item => ({
  id,
  of: union(parts.map((part) => part.of)),
  links: union(parts.map((part) => part.links)),
});

/** Follows the items through a change that HarfBuzz did not describe: equal ids stay the same. */
function follow(before: Item[], after: number[]): Item[] {
  // The longest common subsequence, as in a comparison of two files.
  const size = (length: number) => Array.from({ length }, () => 0);
  const table = Array.from({ length: before.length + 1 }, () => size(after.length + 1));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      table[i]![j] =
        before[i]!.id === after[j]
          ? table[i + 1]![j + 1]! + 1
          : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const result: Item[] = [];
  let [i, j, from] = [0, 0, 0];
  let fresh: number[] = [];
  const close = (end: number) => {
    // A dotted circle is made of nothing.
    const gone = before.slice(from, end);
    for (const id of fresh) result.push(merge(id, gone));
    fresh = [];
  };
  while (i < before.length && j < after.length) {
    if (before[i]!.id === after[j]) {
      close(i);
      result.push(before[i]!);
      i++;
      j++;
      from = i;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else fresh.push(after[j++]!);
  }
  fresh.push(...after.slice(j));
  close(before.length);
  return result;
}

/** The same items in another order. Undefined when something else has changed, too. */
function reorder(before: Item[], after: number[]): Item[] | undefined {
  if (before.length !== after.length) return undefined;
  const left = [...before];
  const found = after.map((id) => {
    const at = left.findIndex((item) => item.id === id);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  });
  return found.every((item) => item !== undefined) ? found : undefined;
}

/** Reads the steps up to the last one, for which the places have to be known. */
export function readSteps(entries: TraceEntry[], text: string, shapes: Shapes) {
  const codePoints = Array.from(text, (char) => char.codePointAt(0)!);
  const steps: Step[] = [];
  let nextKey = 0;
  /** The glyph of a character, or the character itself when that glyph is blank. */
  const alone = (codePoint: number) => {
    const id = shapes.glyph(codePoint);
    const isBlank = id !== 0 && shapes.look(id) === '' && !shapes.isInvisible(codePoint);
    return isBlank ? -codePoint : id;
  };
  let items: Item[] = codePoints.map((codePoint, index) => ({
    ...{ id: alone(codePoint), of: [index], links: [] },
  }));
  /** The look of every shape in the last step. */
  let looks = new Map<number, string>();

  const isHidden = ({ of }: Item) =>
    of.length > 0 && of.every((index) => shapes.isInvisible(codePoints[index]!));
  /** What can be seen: shapes with ink, boxes, and joiners as long as they are there. */
  const lookOf = (item: Item) =>
    isHidden(item) ? `invisible ${item.of.join()}` : item.id === 0 ? 'box' : shapes.look(item.id);

  /**
   * Fonts take a sign away by giving it a blank glyph. Either the same shape comes back in another
   * place, or a neighbour that has changed in the same step now shows it, too.
   */
  const settle = () => {
    const isSeen = (item: Item) => lookOf(item) !== '';
    const isNew = (item: Item) =>
      isSeen(item) && !item.links.some((link) => looks.get(link) === lookOf(item));
    const kept = new Set(items.filter(isSeen).flatMap(({ links }) => links));
    items.forEach((gone, index) => {
      if (isSeen(gone) || gone.links.length === 0 || gone.links.some((link) => kept.has(link)))
        return;
      const near = items
        .map((item, place) => ({ item, distance: Math.abs(place - index) }))
        .filter(({ item }) => isNew(item))
        .sort((a, b) => a.distance - b.distance)
        .map(({ item }) => item);
      const moved = near.find((item) =>
        gone.links.some((link) => looks.get(link) === lookOf(item)),
      );
      if (moved) Object.assign(moved, { of: gone.of, links: gone.links });
      else if (near[0]) Object.assign(near[0], merge(near[0].id, [near[0], gone]));
    });
  };

  const add = (kind: StepKind, rules?: string[]) => {
    if (kind === 'substitute') settle();
    const seen = items.filter((item) => lookOf(item) !== '');
    const heirs = Map.groupBy(
      seen.flatMap(({ links }) => links),
      (link) => link,
    );
    const glyphs = seen.map((item): StepGlyph => {
      const look = lookOf(item);
      const [link] = item.links;
      const same =
        item.links.length === 1 && heirs.get(link!)!.length === 1 && looks.get(link!) === look;
      const key = same ? link! : nextKey++;
      return { key, id: item.id, from: same ? [] : item.links, of: item.of };
    });
    const last = steps.at(-1);
    const unchanged =
      last?.glyphs.length === glyphs.length &&
      glyphs.every(({ key }, index) => key === last.glyphs[index]!.key);
    if (unchanged && kind !== 'syllable') return;
    looks = new Map(seen.map((item, index) => [glyphs[index]!.key, lookOf(item)]));
    // Shapes without ink stay in the list, and what is made of them later knows where they were.
    const keys = new Map(seen.map((item, index) => [item, glyphs[index]!.key]));
    items = items.map((item) => ({ ...item, links: keys.has(item) ? [keys.get(item)!] : [] }));
    steps.push({ kind, ...(rules && { rules }), glyphs });
  };

  add('characters');
  const begin = () => {
    const more = items.length - codePoints.length;
    add(more > 0 ? 'split' : more < 0 ? 'combine' : 'reorder');
    if (codePoints.length > 1) add('syllable');
  };

  let isText = true;
  let rule = '';
  let rules: string[] = [];
  let pending: number[] = [];
  for (const { m: message, t } of entries) {
    const ids = t.map(({ u, g }) => (g === undefined ? alone(u!) : g));
    if (isText && t.every(({ g }) => g !== undefined)) {
      begin();
      isText = false;
      const same = items.length === ids.length;
      items = same ? items.map((item, i) => ({ ...item, id: ids[i]! })) : follow(items, ids);
    }
    if (message.startsWith('start postprocess')) break;
    const [, feature] = /^start lookup \d+ feature '(....)'/.exec(message) ?? [];
    const [, before] = /^(?:ligating glyphs|multiplying glyph) at ([\d,]+)/.exec(message) ?? [];
    if (before) pending = numbers(before);
    const isReordering = /^start (reordering|inserting)/.test(message);
    const goesOn = feature === rule || (FORMS.has(feature!) && FORMS.has(rule));
    if (isReordering || message.startsWith('end table') || (feature && !goesOn)) {
      if (rules.length > 0) add('substitute', rules);
      rules = [];
    }
    rule = feature ?? rule;
    if (ids.length === items.length && ids.every((id, index) => id === items[index]!.id)) continue;
    const isRule = !isText && !/reordering|inserting/.test(message);
    if (isRule && !rules.includes(rule)) rules.push(rule);

    const [, action, at = ''] =
      /^(ligated|replaced|multiplied|end) (?:glyphs?|reordering|inserting)[^\d]*([\d,]*)/.exec(
        message,
      ) ?? [];
    const places = numbers(at);
    let next: Item[] | undefined;
    if (action === 'ligated' && pending.length > 1) {
      const [first] = pending;
      const whole = merge(
        ids[first!]!,
        pending.map((index) => items[index]!),
      );
      next = items.flatMap((item, index) =>
        index === first ? [whole] : pending.includes(index) ? [] : [item],
      );
    } else if (action === 'replaced') {
      next = items.map((item, index) =>
        places.includes(index) ? { ...item, id: ids[index]! } : item,
      );
    } else if (action === 'multiplied' && pending.length === 1) {
      const [only] = pending;
      next = items.flatMap((item, index) =>
        index === only ? places.map((place) => ({ ...item, id: ids[place]! })) : [item],
      );
    } else {
      next = reorder(items, ids);
    }
    const fits = next?.length === ids.length && next.every((item, i) => item.id === ids[i]);
    items = fits ? next! : follow(items, ids);
    if (action === 'end') {
      add(
        items.some(({ id }) => shapes.isCircle(id)) && /insert/.test(message)
          ? 'circle'
          : 'reorder',
      );
    }
  }
  if (isText) begin();

  /** Adds the last step from what HarfBuzz returns, which is in the order from left to right. */
  const place = (
    placed: { id: number; x: number; y: number }[],
    isRightToLeft: boolean,
  ): Step[] => {
    if (isRightToLeft) items.reverse();
    const ids = placed.map(({ id }) => id);
    // Joiners have become blanks, or are gone.
    const next = items.length === ids.length ? items : follow(items, ids);
    const glyphs = placed.flatMap(({ x, y, id }, index): StepGlyph[] => {
      const { links, of } = next[index]!;
      const look = id === 0 ? 'box' : shapes.look(id);
      if (look === '') return [];
      const [link] = links;
      const same = links.length === 1 && looks.get(link!) === look;
      return [{ key: same ? link! : nextKey++, id, from: same ? [] : links, of, x, y }];
    });
    return [...steps, { kind: 'place', glyphs }];
  };
  return { place };
}
