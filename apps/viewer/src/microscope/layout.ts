import type { Shaping } from '@akshar/capture/schema';

/**
 * Works out where each shape of a syllable stands in every step. A shape keeps its key as long as
 * it looks the same, so that it can glide to its next place. All numbers are thousandths of the
 * font size, with y pointing down and the baseline at 0.
 */
export type Syllable = Shaping['syllables'][number];
export type Step = Syllable['steps'][number];

const EM = 1000;
const GAP = 140;
/** Narrow marks get a tile that is as wide as a slim letter. */
const NARROWEST = 260;
/** The room of a joiner, which has no shape of its own. */
const JOINER = { left: 0, right: 480, top: -700, bottom: 0 };

interface Area {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Place {
  x: number;
  y: number;
  /** False before a shape is there and after it is gone. */
  visible: boolean;
  /** Whether this step made the shape, or moved it to another place. */
  changed: boolean;
}

export interface Shape {
  key: number;
  /** Index of the outline in the file. Undefined for joiners. */
  shape: number | undefined;
  /** The characters that it stands for, as indexes. */
  of: number[];
  ink: Area;
  /** One per step. */
  places: Place[];
}

export interface Arrangement {
  shapes: Shape[];
  /** The room that all steps need, so that nothing changes its size on the way. */
  box: { x: number; y: number; width: number; height: number };
}

/** The keys that have changed places. What stays has as much weight as possible. */
export function movedKeys(
  before: number[],
  after: number[],
  weightOf: (key: number) => number,
): Set<number> {
  const kept = after.filter((key) => before.includes(key));
  // The heaviest sequence of shapes that still follow each other as before has not moved.
  const best = kept.map((key) => ({ weight: weightOf(key), from: -1 }));
  kept.forEach((key, i) => {
    for (let j = 0; j < i; j++) {
      const weight = best[j]!.weight + weightOf(key);
      if (before.indexOf(kept[j]!) < before.indexOf(key) && weight > best[i]!.weight) {
        best[i] = { weight, from: j };
      }
    }
  });
  const heaviest = Math.max(0, ...best.map(({ weight }) => weight));
  const still = new Set<number>();
  let at = best.findIndex(({ weight }) => weight === heaviest);
  for (; at >= 0; at = best[at]!.from) still.add(kept[at]!);
  return new Set(kept.filter((key) => !still.has(key)));
}

/** The keys that a step made or moved. */
export function changedKeys({ steps, characters }: Syllable, index: number): Set<number> {
  const step = steps[index]!;
  const keys = step.glyphs.map(({ key }) => key);
  const before = steps[index - 1]?.glyphs.map(({ key }) => key);
  // In the last step all shapes only move together.
  if (!before || step.kind === 'syllable' || step.kind === 'place') return new Set();
  if (step.kind === 'reorder') {
    // Letters and the circle for a missing one stay where they are. Signs and small forms, such as
    // a virama with an r, move.
    const isLetter = (key: number) => {
      const { of } = step.glyphs.find((glyph) => glyph.key === key)!;
      const count = (role: string) => of.filter((at) => characters[at]!.role === role).length;
      return of.length === 0 || count('consonant') > count('virama');
    };
    return movedKeys(before, keys, (key) => (isLetter(key) ? 3 : 1));
  }
  return new Set(keys.filter((key) => !before.includes(key)));
}

export function arrange(syllable: Syllable, file: Pick<Shaping, 'shapes' | 'fonts'>): Arrangement {
  const { steps } = syllable;
  const isRightToLeft = syllable.script === 'Arab';
  const inkOf = (shape: number | undefined): Area => {
    if (shape === undefined) return JOINER;
    const { font, ink } = file.shapes[shape]!;
    const scale = EM / file.fonts[font]!.unitsPerEm;
    const [left, bottom, right, top] = ink.map((value) => value * scale) as typeof ink;
    return { left, right, top: -top, bottom: -bottom };
  };

  // Where the middle of each shape stands in the steps that show it.
  const middle = ({ left, right }: Area) => (left + right) / 2;
  const rows = steps.map((step) => {
    const places = new Map<number, { x: number; y: number }>();
    if (step.kind === 'place') {
      const areas = step.glyphs.map(({ shape, x = 0 }) => {
        const { left, right } = inkOf(shape);
        return { left: x * EM + left, right: x * EM + right };
      });
      const from = Math.min(...areas.map(({ left }) => left));
      const to = Math.max(...areas.map(({ right }) => right));
      step.glyphs.forEach(({ key, x = 0, y = 0 }) => {
        places.set(key, { x: x * EM - (from + to) / 2, y: -y * EM });
      });
      return { places, width: to - from };
    }
    const widths = step.glyphs.map(({ shape }) => {
      const { left, right } = inkOf(shape);
      return Math.max(NARROWEST, right - left);
    });
    const width = widths.reduce((sum, value) => sum + value + GAP, 0);
    let from = -width / 2;
    step.glyphs.forEach(({ key, shape }, index) => {
      const centre = from + (widths[index]! + GAP) / 2;
      from += widths[index]! + GAP;
      places.set(key, { x: (isRightToLeft ? -centre : centre) - middle(inkOf(shape)), y: 0 });
    });
    return { places, width };
  });

  const known = new Map<number, Pick<Shape, 'shape' | 'of' | 'ink'> & { from: number[] }>();
  for (const { glyphs } of steps) {
    for (const { key, shape, of, from } of glyphs) {
      if (!known.has(key)) known.set(key, { shape, of, from, ink: inkOf(shape) });
    }
  }
  const centreAt = (key: number, step: number): number | undefined => {
    const place = rows[step]!.places.get(key);
    if (place) return place.x + middle(known.get(key)!.ink);
    const first = rows.findIndex(({ places }) => places.has(key));
    // Before its time a shape waits where its parts are. Afterwards it goes to what became of it.
    const others =
      step < first
        ? known.get(key)!.from
        : steps
            .slice(first)
            .flatMap(({ glyphs }) => glyphs)
            .filter(({ from }) => from.includes(key))
            .map((heir) => heir.key);
    const centres = others.flatMap((other) => centreAt(other, step) ?? []);
    return centres.length > 0
      ? centres.reduce((sum, value) => sum + value, 0) / centres.length
      : undefined;
  };
  const changes = steps.map((_, index) => changedKeys(syllable, index));
  const shapes = Array.from(known, ([key, { shape, of, ink }]): Shape => {
    const own = rows.find(({ places }) => places.has(key))!.places.get(key)!;
    const places = rows.map((row, step): Place => {
      const place = row.places.get(key);
      const centre = centreAt(key, step);
      return {
        x: place?.x ?? (centre === undefined ? own.x : centre - middle(ink)),
        y: place?.y ?? 0,
        visible: place !== undefined,
        changed: changes[step]!.has(key),
      };
    });
    return { key, shape, of, ink, places };
  });

  const visible = shapes.flatMap(({ ink, places }) =>
    places
      .filter((place) => place.visible)
      .map(({ y }) => ({ top: y + ink.top, bottom: y + ink.bottom })),
  );
  const width = Math.max(EM, ...rows.map((row) => row.width)) + GAP;
  const top = Math.min(-0.75 * EM, ...visible.map((area) => area.top)) - GAP;
  const bottom = Math.max(0.2 * EM, ...visible.map((area) => area.bottom)) + GAP;
  return { shapes, box: { x: -width / 2, y: top, width, height: bottom - top } };
}
